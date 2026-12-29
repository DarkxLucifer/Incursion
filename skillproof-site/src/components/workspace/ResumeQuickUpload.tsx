import { useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, FileUp, Loader2 } from 'lucide-react'

function getUserId(): string {
  try {
    return localStorage.getItem('sp_user_id') || 'usr-local'
  } catch {
    return 'usr-local'
  }
}

export function ResumeQuickUpload() {
  const userId = getUserId()
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{
    filename: string
    skills: string[]
    projectCount: number
    redacted: string[]
  } | null>(null)

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const fd = new FormData()
      fd.append('user_id', userId)
      fd.append('file', file)
      const res = await fetch('/api/resumes/upload', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) {
        setError(data.detail || `Upload failed (HTTP ${res.status}).`)
        return
      }
      // Poll job briefly until done
      const jobId = data.job_id as string
      for (let i = 0; i < 25; i++) {
        await new Promise((r) => setTimeout(r, 250))
        const jr = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`)
        if (!jr.ok) continue
        const j = await jr.json()
        if (j.status === 'completed') {
          const rr = await fetch(`/api/users/${encodeURIComponent(userId)}/resumes`)
          const rd = await rr.json()
          const latest = rd.resumes?.[0]?.extracted
          setResult({
            filename: data.filename,
            skills: latest?.skills ?? [],
            projectCount: (latest?.projects ?? []).length,
            redacted: latest?.pii_detected_fields ?? [],
          })
          return
        }
        if (j.status === 'failed') {
          setError(j.result?.error || 'Resume parsing failed.')
          return
        }
      }
    } catch {
      setError('Backend unreachable — start FastAPI server on port 8000.')
    } finally {
      setLoading(false)
      e.target.value = ''
    }
  }

  return (
    <section className="rounded-[24px] border border-black/12 bg-white p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#ff4800]">
            Resume Upload · PDF or DOCX (max 5 MB)
          </p>
          <h2 className="font-display text-[22px] font-medium text-[#111111]">
            Upload your resume to extract claims
          </h2>
          <p className="text-[13px] text-[#666]">
            Name, college, email, and phone are redacted automatically. Requires{' '}
            <strong>Resume</strong> consent in My Dashboard.
          </p>
        </div>

        <div>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={handleUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => fileRef.current?.click()}
            className="sp-pill-primary"
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <FileUp size={14} />}
            {loading ? 'Parsing…' : 'Upload resume'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#d92d20]/40 bg-[#fff3f1] px-4 py-3 text-[13px] text-[#b42318] flex items-start gap-2"
        >
          <AlertTriangle size={15} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="rounded-2xl border border-[#15803d]/30 bg-[#15803d]/8 p-4 space-y-2 text-[13px]">
          <p className="font-medium text-[#166534] inline-flex items-center gap-1.5">
            <CheckCircle2 size={15} /> Parsed {result.filename} · {result.skills.length} skill(s) ·{' '}
            {result.projectCount} project(s)
          </p>
          {result.redacted.length > 0 && (
            <p className="text-[12px] text-[#444]">
              Hidden fields redacted: <strong>{result.redacted.join(', ')}</strong>
            </p>
          )}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {result.skills.map((s) => (
              <span
                key={s}
                className="rounded-full bg-white border border-black/10 px-2.5 py-0.5 text-[11.5px] font-medium text-[#111]"
              >
                {s}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
