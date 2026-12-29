import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Filter,
  Info,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
} from 'lucide-react'

interface PermSpec {
  app_name: string
  source_app: string
  is_simulated: boolean
  banner: string
  data_requested: string[]
  personas: { key: string; label: string }[]
}

interface RingsEvent {
  offset_s: number
  kind: string
  detail: string
  outcome: string
  event_hash?: string
  prev_hash?: string
}

interface RingsRunResult {
  is_simulated: boolean
  banner: string
  persona: string
  raw_events: RingsEvent[]
  filtered_out: RingsEvent[]
  kept_events: RingsEvent[]
  checks: { check_name: string; status: string; explanation: string }[]
  verdict: string
  review_id: string | null
  card_id: string
  signer_key_id: string
}

function getUserId(): string {
  try {
    return localStorage.getItem('sp_user_id') || 'usr-local'
  } catch {
    return 'usr-local'
  }
}

function verdictMeta(verdict: string, persona: string): {
  badge: string
  cls: string
  detail: string
} {
  if (verdict === 'Strong evidence') {
    return {
      badge: 'Real work (Strong evidence)',
      cls: 'bg-[#15803d]/10 border-[#15803d]/35 text-[#166534]',
      detail: 'Natural pacing, intact hash chain, and passing test runs observed in this simulated session.',
    }
  }
  if (verdict === 'Suspicious') {
    return {
      badge: 'Suspicious / Likely fake activity',
      cls: 'bg-[#fff3f1] border-[#d92d20]/45 text-[#b42318]',
      detail: 'Multiple serious signals triggered (broken hash chain / high similarity). Routed for human review.',
    }
  }
  return {
    badge: persona === 'padded' ? 'Suspicious padding (Needs review)' : 'Needs human review',
    cls: 'bg-[#fff8ec] border-[#d97706]/45 text-[#b45309]',
    detail: 'Weak or conflicting signals observed. Evidence is sent to a human reviewer rather than auto-rejected.',
  }
}

export function WithRingsTab() {
  const userId = getUserId()
  const navigate = useNavigate()

  const [spec, setSpec] = useState<PermSpec | null>(null)
  const [allowed, setAllowed] = useState<boolean | null>(null)
  const [persona, setPersona] = useState('genuine')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [runResult, setRunResult] = useState<RingsRunResult | null>(null)

  useEffect(() => {
    void fetch('/api/rings/permission-spec')
      .then((r) => r.json())
      .then((d: PermSpec) => setSpec(d))
      .catch(() => setError('Backend unreachable — start FastAPI server on port 8000.'))
  }, [])

  const runSimulation = async (targetPersona: string) => {
    setPersona(targetPersona)
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/rings/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, persona: targetPersona }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.detail || 'Simulation run failed.')
        return
      }
      setRunResult(data as RingsRunResult)
    } catch {
      setError('Backend unreachable.')
    } finally {
      setLoading(false)
    }
  }

  const pickRandomPersona = (exclude?: string) => {
    const keys = (spec?.personas ?? [
      { key: 'genuine' },
      { key: 'padded' },
      { key: 'scripted' },
      { key: 'borderline' },
    ]).map((p) => p.key)
    const pool = exclude && keys.length > 1 ? keys.filter((k) => k !== exclude) : keys
    return pool[Math.floor(Math.random() * pool.length)]
  }

  const handlePermission = async (grant: boolean) => {
    setError(null)
    setRunResult(null)
    try {
      const res = await fetch('/api/consents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, source: 'rings', granted: grant }),
      })
      if (!res.ok) {
        setError('Could not save Rings consent decision.')
        return
      }
      setAllowed(grant)
      if (grant) {
        // Immediately show a RANDOM simulated work session card!
        const randomPersona = pickRandomPersona()
        await runSimulation(randomPersona)
      }
    } catch {
      setError('Backend offline — start FastAPI server on port 8000.')
    }
  }

  const meta = runResult ? verdictMeta(runResult.verdict, runResult.persona) : null

  return (
    <div className="space-y-6">
      {/* Mandatory honest Simulated banner */}
      <div className="rounded-2xl border border-[#d97706]/40 bg-[#fff8ec] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <p className="inline-flex items-center gap-2 text-[13.5px] font-medium text-[#92400e]">
          <Info size={16} className="shrink-0" />
          {spec?.banner || 'Simulated preview: Rings is not connected yet.'}
        </p>
        <span className="rounded-full bg-[#92400e]/10 px-2.5 py-0.5 font-mono text-[10.5px] font-medium text-[#92400e]">
          Demo Only · Real Backend Pipeline
        </span>
      </div>

      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6e6e6e]">
          With Rings · Demo Preview
        </p>
        <h1 className="font-display text-[30px] md:text-[38px] font-medium tracking-[-0.035em] text-[#111111] mt-1">
          Rings session verification<span className="text-[#ff4800]">.</span>
        </h1>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#d92d20]/40 bg-[#fff3f1] px-5 py-3.5 text-[13.5px] text-[#b42318]"
        >
          {error}
        </div>
      )}

      {/* Main 2-column layout: Left = Permission / Random Session Card, Right = Demo Notice & How It Works */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-6">
          {/* PERMISSION WINDOW */}
          {allowed === null && spec && (
            <section className="rounded-[28px] border border-black/15 bg-white p-7 md:p-8 space-y-5 shadow-[0_12px_40px_rgba(0,0,0,0.06)]">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#ff4800]">
                  Permission Request · Simulated
                </span>
                <span className="rounded-full bg-[#f4f4f1] px-2.5 py-0.5 font-mono text-[10.5px] text-[#555]">
                  {spec.source_app}
                </span>
              </div>

              <div className="space-y-1.5">
                <h2 className="font-display text-[24px] font-medium text-[#111111]">
                  Allow to view information about my session from work?
                </h2>
                <p className="text-[13.5px] text-[#555]">
                  Clicking Allow immediately pulls a random simulated work session card and runs it
                  through our real backend checks and PyNaCl signing pipeline.
                </p>
              </div>

              <ul className="space-y-2 rounded-2xl border border-black/10 bg-[#fafafa] p-4 text-[13px] text-[#333]">
                {spec.data_requested.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <ShieldCheck size={15} className="text-[#166534] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handlePermission(true)}
                  className="sp-pill-primary px-7"
                >
                  {loading && <Loader2 size={14} className="animate-spin" />}
                  Allow to view my work session
                </button>
                <button
                  type="button"
                  onClick={() => void handlePermission(false)}
                  className="inline-flex items-center justify-center min-h-[44px] rounded-full border border-black/20 px-7 text-[13px] font-medium text-[#111111] hover:bg-black/5 cursor-pointer"
                >
                  Deny
                </button>
              </div>
            </section>
          )}

          {/* DENIED STATE */}
          {allowed === false && (
            <section className="rounded-[24px] border border-black/12 bg-white p-8 space-y-4">
              <p className="inline-flex items-center gap-2 font-medium text-[#111111]">
                <ShieldAlert size={18} className="text-[#ff4800]" />
                Permission denied — zero Rings events collected.
              </p>
              <p className="text-[13.5px] text-[#555]">
                Your denial was saved in the backend{' '}
                <code className="font-mono text-[12px]">consents</code> table.
              </p>
              <button
                type="button"
                onClick={() => setAllowed(null)}
                className="inline-flex items-center min-h-[40px] rounded-full border border-black/20 px-5 text-[12.5px] font-medium cursor-pointer hover:bg-black/5"
              >
                Re-open permission window
              </button>
            </section>
          )}

          {/* ALLOWED: Random session card + persona switcher */}
          {allowed === true && spec && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-black/12 bg-white p-4">
                <div className="flex flex-wrap gap-1.5">
                  {spec.personas.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      disabled={loading}
                      onClick={() => void runSimulation(p.key)}
                      className={`min-h-[36px] rounded-full px-3.5 text-[12px] font-medium cursor-pointer transition-colors ${
                        persona === p.key && runResult
                          ? 'bg-[#111111] text-white'
                          : 'border border-black/12 bg-[#fafafa] text-[#444] hover:border-black/35'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void runSimulation(pickRandomPersona(persona))}
                  className="sp-pill-primary min-h-[38px] px-4 text-[12px]"
                >
                  {loading ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Shuffle size={13} />
                  )}
                  Random session
                </button>
              </div>

              {loading && !runResult && (
                <div className="rounded-[24px] border border-black/10 bg-white p-10 flex items-center justify-center gap-3 text-[14px] text-[#555]">
                  <Loader2 size={18} className="animate-spin text-[#ff4800]" />
                  Pulling random simulated session and running backend checks…
                </div>
              )}

              {runResult && meta && (
                <div className="space-y-5">
                  {/* Random Session Verdict Card */}
                  <section className={`rounded-[26px] border p-6 md:p-7 space-y-4 ${meta.cls}`}>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <p className="font-mono text-[11px] uppercase tracking-[0.07em] opacity-80">
                          Simulated random session · {runResult.persona} · {runResult.card_id}
                        </p>
                        <h2 className="font-display text-[28px] md:text-[34px] font-medium leading-tight">
                          {meta.badge}
                        </h2>
                        <p className="text-[13.5px] opacity-90 max-w-[58ch]">{meta.detail}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/verify?tab=verify&card_id=${encodeURIComponent(runResult.card_id)}`,
                          )
                        }
                        className="sp-pill-primary shrink-0"
                      >
                        Verify in Check a card
                        <ArrowRight size={14} />
                      </button>
                    </div>

                    {runResult.review_id && (
                      <p className="text-[12.5px] font-medium">
                        Auto-routed to SQLite Review Queue:{' '}
                        <code className="font-mono">{runResult.review_id}</code>
                      </p>
                    )}
                  </section>

                  {/* Raw vs Filtered */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <section className="rounded-[24px] border border-black/10 bg-white p-5 space-y-3">
                      <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#6e6e6e]">
                        Raw events ({runResult.raw_events.length}) · Simulated
                      </p>
                      <ul className="space-y-1.5 text-[12px]">
                        {runResult.raw_events.map((ev, i) => (
                          <li
                            key={i}
                            className="rounded-xl bg-[#fafafa] border border-black/8 px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <span className="truncate">
                              <span className="font-mono text-[#777] mr-1.5">+{ev.offset_s}s</span>
                              {ev.detail}
                            </span>
                            <span className="font-mono text-[10px] uppercase text-[#666] shrink-0">
                              {ev.kind}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </section>

                    <section className="rounded-[24px] border border-black/10 bg-white p-5 space-y-3">
                      <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#6e6e6e] inline-flex items-center gap-1.5">
                        <Filter size={12} /> Filtered ({runResult.filtered_out.length} removed) &amp;
                        checks
                      </p>
                      {runResult.filtered_out.length > 0 && (
                        <div className="rounded-xl border border-[#d97706]/35 bg-[#fff8ec] p-2.5 text-[11.5px] text-[#92400e]">
                          {runResult.filtered_out.map((f, i) => (
                            <p key={i} className="font-mono truncate">
                              ✕ Removed: {f.detail}
                            </p>
                          ))}
                        </div>
                      )}
                      <div className="space-y-1.5">
                        {runResult.checks.map((c) => (
                          <div
                            key={c.check_name}
                            className="rounded-xl border border-black/8 bg-[#fafafa] px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                          >
                            <span className="font-medium text-[#111]">{c.check_name}</span>
                            <span className="inline-flex items-center gap-1 font-mono text-[10.5px] shrink-0">
                              {c.status === 'Pass' ? (
                                <CheckCircle2 size={12} className="text-[#166534]" />
                              ) : (
                                <AlertTriangle size={12} className="text-[#b45309]" />
                              )}
                              {c.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT / BOTTOM HONEST DEMO NOTICE & DATA PROCESSING GUIDE */}
        <aside className="xl:col-span-4 rounded-[26px] border border-black/12 bg-[#f3f2ee] p-6 space-y-5">
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#ff4800] font-medium">
              Demo Notice
            </p>
            <h2 className="font-display text-[20px] font-medium text-[#111111]">
              Why this session is simulated
            </h2>
            <p className="text-[13px] leading-[1.55] text-[#444]">
              This preview is strictly for demo purposes because we do not currently have access to
              Rings software. The validation rules, privacy filter, review queue, and PyNaCl
              Ed25519 signing behind it are real.
            </p>
          </div>

          <div className="space-y-2 pt-3 border-t border-black/10">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.07em] text-[#111111] font-medium">
              When connected with Rings
            </p>
            <p className="text-[12.5px] leading-[1.55] text-[#444]">
              Our pluggable adapter reads consenting Rings events (files edited, commands run,
              timestamps, and approved AI-agent actions), strips private paths like{' '}
              <code className="font-mono text-[11px]">.env</code> and personal folders, verifies the
              event hash chain, flags padding/scripts, routes unsure cases to a human reviewer, and
              signs the final card with Ed25519.
            </p>
          </div>

          <div className="space-y-2 pt-3 border-t border-black/10">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.07em] text-[#111111] font-medium">
              Without Rings (working today)
            </p>
            <p className="text-[12.5px] leading-[1.55] text-[#444]">
              In the <strong>Without Rings</strong> tab, we process public GitHub repositories,
              uploaded PDF/DOCX resumes (PII redacted), safe Project ZIPs (Winnowing copy detection),
              and timed live coding challenges through the same backend checks and review queue.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
