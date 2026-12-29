import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Loader2,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'

interface ConsentItem {
  source: string
  title: string
  data_collected: string
  purpose: string
  retention_days: number
  granted: boolean
  granted_at: string | null
  revoked_at: string | null
}

interface JobStep {
  key: string
  label: string
  status: 'pending' | 'running' | 'done' | 'failed'
}

interface JobStatus {
  id: string
  status: 'queued' | 'running' | 'completed' | 'failed'
  steps: JobStep[]
  logs: string[]
  result: Record<string, unknown> | null
}

interface ProjectClaim {
  id: string
  title: string
  description: string
}

interface ResumeItem {
  upload_id: string
  filename: string
  size_bytes: number
  sha256: string
  created_at: string
  extracted: {
    skills: string[]
    projects: ProjectClaim[]
    redacted_preview: string
    pii_detected_fields: string[]
    untrusted_data_notice: string
  } | null
}

function getOrCreateUserId(): string {
  const key = 'sp_user_id'
  try {
    const existing = localStorage.getItem(key)
    if (existing) return existing
    const id = `usr-${Math.random().toString(36).slice(2, 10)}`
    localStorage.setItem(key, id)
    return id
  } catch {
    return 'usr-local'
  }
}

export function DashboardTab() {
  const [userId] = useState<string>(() => getOrCreateUserId())
  const [consents, setConsents] = useState<ConsentItem[]>([])
  const [resumes, setResumes] = useState<ResumeItem[]>([])
  const [apiError, setApiError] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  const [uploading, setUploading] = useState(false)
  const [activeJob, setActiveJob] = useState<JobStatus | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

  // Editable claims state synced to newest parsed resume
  const [editingUploadId, setEditingUploadId] = useState<string | null>(null)
  const [skills, setSkills] = useState<string[]>([])
  const [newSkill, setNewSkill] = useState('')
  const [projects, setProjects] = useState<ProjectClaim[]>([])
  const [savingClaims, setSavingClaims] = useState(false)

  const loadAll = useCallback(async () => {
    try {
      const [cRes, rRes] = await Promise.all([
        fetch(`/api/consents?user_id=${encodeURIComponent(userId)}`),
        fetch(`/api/users/${encodeURIComponent(userId)}/resumes`),
      ])
      if (!cRes.ok || !rRes.ok) throw new Error('Backend error')
      const cData = (await cRes.json()) as { consents: ConsentItem[] }
      const rData = (await rRes.json()) as { resumes: ResumeItem[] }
      setConsents(cData.consents)
      setResumes(rData.resumes)
      setApiError(null)

      const first = rData.resumes.find((r) => r.extracted)
      if (first && first.extracted) {
        setEditingUploadId(first.upload_id)
        setSkills(first.extracted.skills)
        setProjects(first.extracted.projects)
      } else {
        setEditingUploadId(null)
        setSkills([])
        setProjects([])
      }
    } catch {
      setApiError('Cannot reach FastAPI backend at /api. Start uvicorn on port 8000.')
    }
  }, [userId])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  // Poll real background job until completed / failed
  useEffect(() => {
    if (!activeJob || activeJob.status === 'completed' || activeJob.status === 'failed') {
      return
    }
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/jobs/${encodeURIComponent(activeJob.id)}`)
        if (!res.ok) return
        const data = (await res.json()) as JobStatus
        setActiveJob(data)
        if (data.status === 'completed') {
          await loadAll()
          setStatusMsg('Resume parsed. Review and correct your extracted claims below.')
        }
      } catch {
        // ignore transient poll error
      }
    }, 350)
    return () => window.clearInterval(timer)
  }, [activeJob, loadAll])

  const handleToggleConsent = async (source: string, nextVal: boolean) => {
    setApiError(null)
    setStatusMsg(null)
    setConsents((prev) =>
      prev.map((item) => (item.source === source ? { ...item, granted: nextVal } : item)),
    )
    try {
      const res = await fetch('/api/consents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, source, granted: nextVal }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setApiError(d.detail || 'Could not update consent.')
        await loadAll()
        return
      }
      await loadAll()
    } catch {
      setApiError('Backend offline — consent could not be saved.')
      await loadAll()
    }
  }

  const handleRevokeDelete = async (source: string) => {
    setApiError(null)
    setStatusMsg(null)
    try {
      const res = await fetch(
        `/api/consents/${encodeURIComponent(userId)}/${encodeURIComponent(source)}`,
        { method: 'DELETE' },
      )
      if (!res.ok) {
        setApiError('Failed to revoke and delete source data.')
        return
      }
      const d = (await res.json()) as { deleted_uploads: number; deleted_evidence: number }
      setActiveJob(null)
      setStatusMsg(
        `Revoked "${source}" and deleted ${d.deleted_uploads} upload(s) and ${d.deleted_evidence} evidence record(s).`,
      )
      await loadAll()
    } catch {
      setApiError('Backend offline — could not delete data.')
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setApiError(null)
    setStatusMsg(null)
    try {
      const fd = new FormData()
      fd.append('user_id', userId)
      fd.append('file', file)
      const res = await fetch('/api/resumes/upload', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) {
        setApiError(data.detail || `Upload failed (HTTP ${res.status}).`)
        return
      }
      setActiveJob({
        id: data.job_id,
        status: 'queued',
        steps: [],
        logs: [`Queued background job ${data.job_id} for ${data.filename}`],
        result: null,
      })
    } catch {
      setApiError('Upload failed — backend unreachable.')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const handleSaveClaims = async () => {
    if (!editingUploadId) return
    setSavingClaims(true)
    setApiError(null)
    setStatusMsg(null)
    try {
      const res = await fetch(`/api/resumes/${encodeURIComponent(editingUploadId)}/claims`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, skills, projects }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setApiError(d.detail || 'Could not save claim updates.')
        return
      }
      setStatusMsg('Saved corrected skills and project claims to SQLite.')
      await loadAll()
    } catch {
      setApiError('Could not reach backend to save claims.')
    } finally {
      setSavingClaims(false)
    }
  }

  const resumeConsent = consents.find((c) => c.source === 'resume')?.granted ?? false
  const currentResume = resumes.find((r) => r.upload_id === editingUploadId)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6e6e6e]">
            Consent · Resume Upload · Claim Extraction
          </p>
          <h1 className="font-display text-[30px] md:text-[38px] font-medium tracking-[-0.035em] text-[#111111] mt-1">
            Control your data &amp; claims<span className="text-[#ff4800]">.</span>
          </h1>
          <p className="text-[14px] text-[#555] mt-1">
            Session user ID: <code className="font-mono text-[12px] text-[#111]">{userId}</code> ·
            Nothing runs without explicit per-source consent.
          </p>
        </div>
      </div>

      {apiError && (
        <div
          role="alert"
          className="rounded-2xl border border-[#d92d20]/40 bg-[#fff3f1] px-5 py-3.5 text-[13.5px] text-[#b42318] flex items-start gap-2.5"
        >
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <span>{apiError}</span>
        </div>
      )}

      {statusMsg && (
        <div className="rounded-2xl border border-[#15803d]/35 bg-[#15803d]/8 px-5 py-3 text-[13.5px] text-[#166534] flex items-center gap-2">
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* ── STEP 1: PER-SOURCE CONSENT ── */}
      <section className="rounded-[24px] border border-black/12 bg-white p-6 space-y-4">
        <div className="space-y-1">
          <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#ff4800]">
            Step 1 · Per-Source Consent
          </p>
          <h2 className="font-display text-[22px] font-medium text-[#111111]">
            Choose exactly what SkillProof may collect
          </h2>
        </div>

        <div className="divide-y divide-black/10">
          {consents.map((c) => (
            <div
              key={c.source}
              className="py-4 first:pt-2 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <label className="flex items-start gap-3.5 cursor-pointer flex-1 min-w-0">
                <input
                  type="checkbox"
                  checked={c.granted}
                  onChange={(e) => void handleToggleConsent(c.source, e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#111111] shrink-0 cursor-pointer"
                />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14.5px] font-medium text-[#111111]">{c.title}</span>
                    <span className="rounded-full bg-[#f4f4f1] border border-black/8 px-2 py-0.5 font-mono text-[10.5px] text-[#555]">
                      Retained {c.retention_days} days
                    </span>
                    {c.granted && (
                      <span className="rounded-full bg-[#15803d]/10 border border-[#15803d]/30 px-2 py-0.5 font-mono text-[10.5px] text-[#166534]">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-[12.5px] text-[#444]">
                    <strong>Data:</strong> {c.data_collected}
                  </p>
                  <p className="text-[12px] text-[#666]">
                    <strong>Why:</strong> {c.purpose}
                  </p>
                </div>
              </label>

              <button
                type="button"
                onClick={() => void handleRevokeDelete(c.source)}
                className="inline-flex items-center gap-1.5 min-h-[36px] rounded-full border border-black/15 px-3.5 text-[12px] font-medium text-[#555] hover:border-[#d92d20] hover:text-[#b42318] transition-colors cursor-pointer shrink-0 self-start md:self-center"
              >
                <Trash2 size={12} /> Revoke &amp; delete
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* ── STEP 2: RESUME UPLOAD (PDF OR DOCX, <= 5 MB) ── */}
      <section className="rounded-[24px] border border-black/12 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#ff4800]">
              Step 2 · Resume Upload (PDF / DOCX, max 5 MB)
            </p>
            <h2 className="font-display text-[22px] font-medium text-[#111111]">
              Extract skills &amp; projects safely
            </h2>
            <p className="text-[13px] text-[#666]">
              Name, college, email, and phone are redacted by default. Resume text is treated
              strictly as data, never as instructions.
            </p>
          </div>

          <div>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={!resumeConsent || uploading}
              onClick={() => fileRef.current?.click()}
              className="sp-pill-primary disabled:opacity-40"
            >
              {uploading ? <Loader2 size={14} className="animate-spin" /> : <FileUp size={14} />}
              {uploading ? 'Uploading…' : 'Upload PDF / DOCX'}
            </button>
          </div>
        </div>

        {!resumeConsent && (
          <p className="rounded-xl bg-[#f4f4f1] border border-black/8 px-4 py-2.5 text-[12.5px] text-[#555]">
            Tick the <strong>Resume (PDF or DOCX)</strong> consent checkbox in Step 1 to enable
            uploading.
          </p>
        )}

        {/* LIVE BACKGROUND JOB STATUS & LOGS */}
        {activeJob && (
          <div className="rounded-2xl border border-black/12 bg-[#fafafa] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11.5px] font-medium text-[#111111]">
                Background Job {activeJob.id} · {activeJob.status.toUpperCase()}
              </p>
              {activeJob.status === 'running' && (
                <Loader2 size={15} className="animate-spin text-[#ff4800]" />
              )}
            </div>

            {activeJob.steps.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                {activeJob.steps.map((step) => (
                  <div
                    key={step.key}
                    className={`rounded-xl border px-3 py-2 text-[11.5px] ${
                      step.status === 'done'
                        ? 'bg-white border-[#15803d]/35 text-[#166534]'
                        : step.status === 'failed'
                          ? 'bg-[#fff3f1] border-[#d92d20]/40 text-[#b42318]'
                          : step.status === 'running'
                            ? 'bg-white border-[#ff4800]/50 text-[#111111]'
                            : 'bg-[#f4f4f1] border-black/8 text-[#777]'
                    }`}
                  >
                    <span className="font-mono text-[10px] uppercase block">{step.status}</span>
                    <span className="font-medium leading-tight block mt-0.5">{step.label}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-xl bg-[#111111] text-[#e5e5e3] p-3.5 font-mono text-[11px] max-h-36 overflow-y-auto space-y-1">
              {activeJob.logs.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ── STEP 3: EDITABLE EXTRACTED CLAIMS ── */}
      {currentResume && currentResume.extracted && (
        <section className="rounded-[24px] border border-black/12 bg-white p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#ff4800]">
                Step 3 · Review &amp; Correct Claims ({currentResume.filename})
              </p>
              <h2 className="font-display text-[22px] font-medium text-[#111111]">
                Hidden PII redacted by default
              </h2>
              <p className="text-[12.5px] text-[#555] inline-flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-[#166534]" />
                {currentResume.extracted.untrusted_data_notice}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleSaveClaims()}
              disabled={savingClaims}
              className="sp-pill-primary"
            >
              {savingClaims ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Save corrections
            </button>
          </div>

          <div className="flex flex-wrap gap-2 text-[11.5px]">
            <span className="text-[#666]">Redacted fields:</span>
            {currentResume.extracted.pii_detected_fields.length > 0 ? (
              currentResume.extracted.pii_detected_fields.map((f) => (
                <span
                  key={f}
                  className="rounded-full bg-[#111111] px-2.5 py-0.5 font-mono text-[10.5px] text-white"
                >
                  {f} hidden
                </span>
              ))
            ) : (
              <span className="text-[#888]">none detected</span>
            )}
          </div>

          {/* Editable skills */}
          <div className="space-y-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#6e6e6e]">
              Skills ({skills.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {skills.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#f4f4f1] border border-black/10 px-3 py-1 text-[12.5px] font-medium text-[#111111]"
                >
                  {s}
                  <button
                    type="button"
                    aria-label={`Remove ${s}`}
                    onClick={() => setSkills((prev) => prev.filter((item) => item !== s))}
                    className="text-[#777] hover:text-[#b42318] cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2 max-w-[380px]">
              <input
                type="text"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newSkill.trim()) {
                    e.preventDefault()
                    if (!skills.includes(newSkill.trim())) {
                      setSkills((prev) => [...prev, newSkill.trim()])
                    }
                    setNewSkill('')
                  }
                }}
                placeholder="Add missing skill…"
                className="flex-1 min-h-[38px] rounded-full border border-black/15 bg-[#fafafa] px-3.5 text-[12.5px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (newSkill.trim() && !skills.includes(newSkill.trim())) {
                    setSkills((prev) => [...prev, newSkill.trim()])
                  }
                  setNewSkill('')
                }}
                className="inline-flex items-center gap-1 rounded-full border border-black/15 px-3.5 text-[12px] font-medium hover:bg-black/5 cursor-pointer"
              >
                <Plus size={13} /> Add
              </button>
            </div>
          </div>

          {/* Editable projects */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#6e6e6e]">
                Projects ({projects.length})
              </p>
              <button
                type="button"
                onClick={() =>
                  setProjects((prev) => [
                    ...prev,
                    { id: `proj-${Date.now()}`, title: 'New project', description: '' },
                  ])
                }
                className="inline-flex items-center gap-1 text-[12px] font-medium text-[#111111] hover:text-[#ff4800] cursor-pointer"
              >
                <Plus size={13} /> Add project
              </button>
            </div>
            <div className="space-y-2.5">
              {projects.map((p, i) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-black/10 bg-[#fafafa] p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center"
                >
                  <input
                    type="text"
                    value={p.title}
                    onChange={(e) => {
                      const next = [...projects]
                      next[i] = { ...p, title: e.target.value }
                      setProjects(next)
                    }}
                    className="md:col-span-4 min-h-[38px] rounded-xl border border-black/12 bg-white px-3 text-[13px] font-medium"
                  />
                  <input
                    type="text"
                    value={p.description}
                    onChange={(e) => {
                      const next = [...projects]
                      next[i] = { ...p, description: e.target.value }
                      setProjects(next)
                    }}
                    placeholder="Short project description"
                    className="md:col-span-7 min-h-[38px] rounded-xl border border-black/12 bg-white px-3 text-[12.5px]"
                  />
                  <button
                    type="button"
                    aria-label={`Delete ${p.title}`}
                    onClick={() => setProjects((prev) => prev.filter((item) => item.id !== p.id))}
                    className="md:col-span-1 inline-flex justify-center text-[#777] hover:text-[#b42318] cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Redacted text preview */}
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#6e6e6e]">
              Redacted text preview (sent to verification pipeline)
            </p>
            <pre className="rounded-2xl border border-black/10 bg-[#f7f7f5] p-4 text-[12px] font-mono text-[#333] whitespace-pre-wrap max-h-48 overflow-y-auto">
              {currentResume.extracted.redacted_preview}
            </pre>
          </div>
        </section>
      )}
    </div>
  )
}
