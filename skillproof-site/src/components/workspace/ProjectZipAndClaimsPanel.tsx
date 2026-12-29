import { useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  FileArchive,
  GitBranch,
  HelpCircle,
  Loader2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react'

interface CheckRow {
  check_name: string
  status: 'Pass' | 'Warning' | 'Not checked'
  explanation: string
  links?: { label: string; url: string }[]
}

interface CopyMatch {
  target_file: string
  reference_label: string
  reference_file: string
  shared_fingerprints: number
  similarity: number
  target_line: number
  reference_line: number
  target_snippet: string
  reference_snippet: string
}

interface ZipResponse {
  evidence_id: string
  filename: string
  verdict: string
  summary: {
    file_count: number
    dependencies: string[]
    test_files: string[]
    placeholder_hits: { file: string; line: number; snippet: string }[]
    readme_claims_verified: string[]
    readme_claims_missing: string[]
  }
  checks: CheckRow[]
  copy_report: {
    compared_reference_files: number
    match_count: number
    max_similarity: number
    matches: CopyMatch[]
  }
}

interface ClaimEval {
  claim: string
  status: 'Supported' | 'Partly supported' | 'No evidence' | 'Contradicted'
  explanation: string
  evidence_links: { id: string; source: string; title: string }[]
}

function getUserId(): string {
  try {
    return localStorage.getItem('sp_user_id') || 'usr-local'
  } catch {
    return 'usr-local'
  }
}

function StatusBadge({ status }: { status: string }) {
  const cls =
    status === 'Pass' || status === 'Supported'
      ? 'bg-[#15803d]/10 border-[#15803d]/30 text-[#166534]'
      : status === 'Warning' || status === 'Partly supported'
        ? 'bg-[#fff8ec] border-[#d97706]/45 text-[#b45309]'
        : status === 'Contradicted'
          ? 'bg-[#fff3f1] border-[#d92d20]/45 text-[#b42318]'
          : 'bg-black/[0.05] border-black/12 text-[#555]'
  const Icon =
    status === 'Pass' || status === 'Supported'
      ? CheckCircle2
      : status === 'Warning' || status === 'Contradicted' || status === 'Partly supported'
        ? AlertTriangle
        : HelpCircle
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium shrink-0 ${cls}`}
    >
      <Icon size={11} />
      {status}
    </span>
  )
}

export function ProjectZipAndClaimsPanel() {
  const userId = getUserId()
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [zipLoading, setZipLoading] = useState(false)
  const [zipError, setZipError] = useState<string | null>(null)
  const [zipRes, setZipRes] = useState<ZipResponse | null>(null)

  const [claimsLoading, setClaimsLoading] = useState(false)
  const [claims, setClaims] = useState<ClaimEval[] | null>(null)
  const [claimsNote, setClaimsNote] = useState<string | null>(null)

  const handleZipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setZipLoading(true)
    setZipError(null)
    try {
      const fd = new FormData()
      fd.append('user_id', userId)
      fd.append('file', file)
      const res = await fetch('/api/zip/analyze', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) {
        setZipError(data.detail || `ZIP check failed (HTTP ${res.status}).`)
        setZipRes(null)
        return
      }
      setZipRes(data as ZipResponse)
    } catch {
      setZipError('Backend unreachable — start FastAPI server on port 8000.')
    } finally {
      setZipLoading(false)
      e.target.value = ''
    }
  }

  const handleEvalClaims = async () => {
    setClaimsLoading(true)
    setClaimsNote(null)
    try {
      const res = await fetch('/api/claims/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId }),
      })
      const data = (await res.json()) as { claims: ClaimEval[]; note?: string }
      setClaims(data.claims ?? [])
      if (data.note) setClaimsNote(data.note)
    } catch {
      setClaimsNote('Could not reach backend to evaluate resume claims.')
    } finally {
      setClaimsLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Safe Project ZIP Upload */}
      <section className="rounded-[24px] border border-black/12 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#ff4800]">
              Backend Analysis · Project ZIP &amp; Winnowing Copy Detection
            </p>
            <h2 className="font-display text-[22px] font-medium text-[#111111]">
              Inspect a project ZIP safely
            </h2>
            <p className="text-[13px] text-[#666]">
              Rejects zip-slip paths, symlinks, and bombs. Never executes uploaded code. Checks
              structure, dependencies, placeholders, README vs code, and Winnowing matches.
            </p>
          </div>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept=".zip,application/zip"
              onChange={handleZipUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={zipLoading}
              onClick={() => fileRef.current?.click()}
              className="sp-pill-primary"
            >
              {zipLoading ? <Loader2 size={14} className="animate-spin" /> : <FileArchive size={14} />}
              {zipLoading ? 'Inspecting…' : 'Upload Project ZIP'}
            </button>
          </div>
        </div>

        {zipError && (
          <div
            role="alert"
            className="rounded-xl border border-[#d92d20]/40 bg-[#fff3f1] px-4 py-3 text-[13px] text-[#b42318]"
          >
            {zipError}
          </div>
        )}

        {zipRes && (
          <div className="space-y-4 pt-2 border-t border-black/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium text-[#111111]">
                {zipRes.filename} · {zipRes.summary.file_count} files ·{' '}
                {zipRes.summary.dependencies.length} deps · {zipRes.summary.test_files.length} test(s)
              </p>
              <span className="rounded-full bg-[#111111] px-3 py-1 text-[11.5px] font-medium text-white">
                {zipRes.verdict}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {zipRes.checks.map((c) => (
                <div
                  key={c.check_name}
                  className="rounded-2xl border border-black/10 bg-[#fafafa] p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-medium text-[#111111]">{c.check_name}</span>
                    <StatusBadge status={c.status} />
                  </div>
                  <p className="text-[12.5px] text-[#555]">{c.explanation}</p>
                </div>
              ))}
            </div>

            {/* Side-by-side Winnowing copy matches */}
            {zipRes.copy_report.matches.length > 0 && (
              <div className="space-y-3">
                <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#b42318] flex items-center gap-1.5 font-medium">
                  <ShieldAlert size={14} /> Side-by-side Winnowing matching lines
                </p>
                {zipRes.copy_report.matches.map((m, i) => (
                  <div
                    key={`${m.target_file}-${i}`}
                    className="rounded-2xl border border-[#d92d20]/30 bg-[#fff3f1]/50 p-4 space-y-2.5"
                  >
                    <p className="text-[12.5px] font-medium text-[#111111]">
                      {m.target_file} ↔ {m.reference_label} ({m.reference_file}) · similarity{' '}
                      {Math.round(m.similarity * 100)}% ({m.shared_fingerprints} shared fingerprints)
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-[11px]">
                      <pre className="rounded-xl bg-white border border-black/10 p-3 overflow-x-auto text-[#111]">
                        {m.target_snippet}
                      </pre>
                      <pre className="rounded-xl bg-white border border-black/10 p-3 overflow-x-auto text-[#b42318]">
                        {m.reference_snippet}
                      </pre>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Resume Claim Cross-Evaluation */}
      <section className="rounded-[24px] border border-black/12 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#6e6e6e]">
              Evidence-to-Claim Mapping
            </p>
            <h2 className="font-display text-[22px] font-medium text-[#111111]">
              Evaluate resume claims
            </h2>
            <p className="text-[13px] text-[#666]">
              Maps each extracted resume skill to your stored GitHub / ZIP evidence. No evidence
              does not mean false.
            </p>
          </div>
          <button
            type="button"
            disabled={claimsLoading}
            onClick={() => void handleEvalClaims()}
            className="inline-flex items-center gap-1.5 min-h-[42px] rounded-full border border-black/20 px-5 text-[13px] font-medium text-[#111111] hover:bg-black/5 cursor-pointer"
          >
            {claimsLoading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            Evaluate claims
          </button>
        </div>

        {claimsNote && <p className="text-[13px] text-[#666]">{claimsNote}</p>}

        {claims && claims.length > 0 && (
          <div className="divide-y divide-black/10 border-t border-black/10">
            {claims.map((cl) => (
              <div
                key={cl.claim}
                className="py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <p className="text-[14px] font-medium text-[#111111]">{cl.claim}</p>
                  <p className="text-[12.5px] text-[#555]">{cl.explanation}</p>
                </div>
                <StatusBadge status={cl.status} />
              </div>
            ))}
          </div>
        )}
      </section>

      <p className="text-[11.5px] text-[#777] flex items-center gap-1.5">
        <GitBranch size={12} /> Requires active <strong>Project ZIP upload</strong> consent in My
        Dashboard.
      </p>
    </div>
  )
}
