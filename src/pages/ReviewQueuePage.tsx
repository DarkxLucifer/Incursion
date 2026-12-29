import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, XCircle, Clock, AlertTriangle } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { StatusPill, TrustBadge } from '../components/StatusPill'

export function ReviewQueuePage() {
  const { sessions, validations, decisions, submitDecision } = useApp()
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})

  const queue = sessions.filter((s) => validations[s.session_id]?.status === 'needs_review')

  const handleAction = (sessionId: string, decision: 'approved' | 'rejected') => {
    const note = (notes[sessionId] ?? '').trim()
    if (!note) {
      setErrors((prev) => ({
        ...prev,
        [sessionId]: 'A short note is required before approving or rejecting.',
      }))
      return
    }
    setErrors((prev) => ({ ...prev, [sessionId]: '' }))
    submitDecision(sessionId, decision, note)
  }

  return (
    <main className="mx-auto max-w-[1200px] px-6 pt-28 pb-16 animate-calm">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-black/10">
        <div className="space-y-3">
          <p className="hp-eyebrow">Reviewer Queue · Human-in-the-Loop</p>
          <h1 className="font-display text-[36px] md:text-[52px] font-medium tracking-[-0.04em] leading-[1.08]">
            Uncertain cases<span className="text-[#ff4000]">.</span>
          </h1>
          <p className="text-[16px] text-[#555555] max-w-[62ch]">
            Pasting alone does not prove cheating. Borderline sessions come here so a human
            reviewer inspects the timeline and records a decision with a required note.
          </p>
        </div>

        <Link to="/verify?persona=borderline" className="hp-btn-secondary shrink-0">
          View borderline card
        </Link>
      </div>

      {queue.length === 0 ? (
        <div className="hp-card mt-8 p-12 text-center text-[#6e6e6e]">
          No sessions currently need manual review.
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          {queue.map((session) => {
            const v = validations[session.session_id]
            const decision = decisions[session.session_id]
            const noteVal = notes[session.session_id] ?? ''
            const err = errors[session.session_id]

            return (
              <article key={session.session_id} className="hp-card p-8 space-y-6">
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[12px] text-[#6e6e6e]">
                        {session.session_id}
                      </span>
                      <TrustBadge level={session.trust_level} />
                      <StatusPill status={v.status} />
                    </div>
                    <h2 className="font-display text-[24px] md:text-[28px] font-medium">
                      {session.title}
                    </h2>
                    <p className="text-[14px] text-[#555555]">
                      {session.skill_tag} · {session.duration_minutes} minutes · Similarity{' '}
                      {Math.round(session.max_similarity_score * 100)}% · Gap variation{' '}
                      {v.timing_variance}
                    </p>
                  </div>

                  {decision && (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-medium border ${
                        decision.decision === 'approved'
                          ? 'bg-[#60a8c0]/15 border-[#60a8c0]/50 text-[#174857]'
                          : 'bg-[#ff4000]/10 border-[#ff4000]/45 text-[#9c2b00]'
                      }`}
                    >
                      {decision.decision === 'approved' ? (
                        <CheckCircle2 size={15} aria-hidden="true" />
                      ) : (
                        <XCircle size={15} aria-hidden="true" />
                      )}
                      {decision.decision === 'approved' ? 'Approved' : 'Rejected'}
                    </span>
                  )}
                </div>

                {/* Flagged reasons */}
                <div className="rounded-2xl border border-black/10 bg-[#fafafa] p-5 space-y-2">
                  <p className="text-[12px] uppercase tracking-[0.06em] text-[#6e6e6e] font-medium flex items-center gap-1.5">
                    <AlertTriangle size={13} className="text-[#ff4000]" aria-hidden="true" />
                    Why it was sent here
                  </p>
                  <ul className="space-y-1.5 text-[14px] text-[#333]">
                    {v.flags.map((f) => (
                      <li key={f.code}>
                        <strong className="text-black">{f.label}:</strong> {f.detail}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Event Timeline */}
                <div className="space-y-3">
                  <p className="hp-eyebrow flex items-center gap-1.5">
                    <Clock size={13} aria-hidden="true" />
                    Event Timeline (Sanitized)
                  </p>
                  <ol className="space-y-2 border-l border-black/15 pl-5">
                    {session.events.map((ev) => (
                      <li key={ev.event_id} className="relative text-[14px]">
                        <span
                          className={`absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border border-white ${
                            ev.action === 'paste_block'
                              ? 'bg-[#ff4000]'
                              : ev.outcome === 'pass'
                                ? 'bg-[#60a8c0]'
                                : ev.outcome === 'fail'
                                  ? 'bg-[#909090]'
                                  : 'bg-[#000000]'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-[#171717]">
                            <span className="font-mono text-[12px] text-[#6e6e6e] mr-2">
                              +{Math.round(ev.offset_seconds / 60)}m
                            </span>
                            {ev.summary}
                            {ev.paste_chars ? (
                              <span className="text-[12px] text-[#9c2b00] ml-2">
                                ({ev.paste_chars} chars)
                              </span>
                            ) : null}
                          </span>
                          <span className="font-mono text-[11px] text-[#909090]">
                            {ev.outcome}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Required Note & Decision Buttons */}
                <div className="pt-5 border-t border-black/10 space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`note-${session.session_id}`}
                      className="text-[12px] uppercase tracking-[0.06em] text-[#6e6e6e] font-medium block"
                    >
                      Reviewer note (required)
                    </label>
                    <textarea
                      id={`note-${session.session_id}`}
                      rows={2}
                      value={noteVal}
                      onChange={(e) => {
                        setNotes((prev) => ({ ...prev, [session.session_id]: e.target.value }))
                        if (err) setErrors((prev) => ({ ...prev, [session.session_id]: '' }))
                      }}
                      placeholder="Explain why this evidence is accepted or rejected…"
                      className="w-full rounded-2xl border border-black/20 bg-white px-4 py-3 text-[14px] text-black placeholder:text-[#909090]"
                    />
                    {err && <p className="text-[12px] text-[#ff4000] font-medium">{err}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleAction(session.session_id, 'approved')}
                      className="hp-btn-primary"
                    >
                      <CheckCircle2 size={15} aria-hidden="true" />
                      Approve claim
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAction(session.session_id, 'rejected')}
                      className="hp-btn-secondary"
                    >
                      <XCircle size={15} aria-hidden="true" />
                      Reject claim
                    </button>
                    {decision && (
                      <span className="text-[13px] text-[#555555]">
                        Recorded: “{decision.note}”
                      </span>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </main>
  )
}
