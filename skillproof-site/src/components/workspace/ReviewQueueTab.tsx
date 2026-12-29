import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, RefreshCw, XCircle } from 'lucide-react'
import { playApprove, playClick } from '../../lib/sound'

interface DbReview {
  id: string
  user_id: string
  target_type: string
  target_id: string
  reason: string
  status: 'pending' | 'approved' | 'rejected'
  decision_note: string | null
  decided_at: string | null
  created_at: string
}

export function ReviewQueueTab() {
  const [reviews, setReviews] = useState<DbReview[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [noteErrors, setNoteErrors] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/reviews')
      if (!res.ok) throw new Error('HTTP error')
      const data = (await res.json()) as { reviews: DbReview[] }
      setReviews(data.reviews ?? [])
    } catch {
      setError('Cannot reach FastAPI backend at /api/reviews. Start uvicorn on port 8000.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const decide = async (id: string, decision: 'approved' | 'rejected') => {
    const note = (notes[id] ?? '').trim()
    if (!note) {
      setNoteErrors((prev) => ({ ...prev, [id]: 'A reviewer note is required.' }))
      return
    }
    setNoteErrors((prev) => ({ ...prev, [id]: '' }))
    try {
      const res = await fetch(`/api/reviews/${encodeURIComponent(id)}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, note }),
      })
      const data = await res.json()
      if (!res.ok) {
        setNoteErrors((prev) => ({ ...prev, [id]: data.detail || 'Could not save decision.' }))
        return
      }
      if (decision === 'approved') playApprove()
      else playClick()
      await load()
    } catch {
      setError('Backend offline — decision was not saved.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6e6e6e]">
            Review Queue · Persisted in SQLite
          </p>
          <h1 className="font-display text-[30px] md:text-[38px] font-medium tracking-[-0.035em] text-[#111111] mt-1">
            Uncertain cases<span className="text-[#ff4800]">.</span>
          </h1>
          <p className="text-[14px] text-[#555] max-w-[62ch] mt-1">
            Every decision is written directly to the SQLite <code className="font-mono text-[12px]">reviews</code>{' '}
            table and logged in <code className="font-mono text-[12px]">audit_log</code>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 min-h-[38px] rounded-full border border-black/15 bg-white px-4 text-[12px] font-medium hover:bg-black/5 cursor-pointer"
        >
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#d92d20]/40 bg-[#fff3f1] px-5 py-3.5 text-[13.5px] text-[#b42318]"
        >
          {error}
        </div>
      )}

      {!loading && reviews.length === 0 && !error && (
        <div className="rounded-[24px] border border-black/10 bg-white p-10 text-center text-[14px] text-[#666]">
          No review items queued in SQLite yet. Submit a challenge with a paste or send warnings
          from Without Rings.
        </div>
      )}

      <div className="space-y-4">
        {reviews.map((rev) => (
          <article
            key={rev.id}
            className="rounded-[24px] border border-black/12 bg-white p-6 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#6e6e6e]">
                  <span>{rev.id}</span>
                  <span>·</span>
                  <span className="uppercase">{rev.target_type}</span>
                  <span>·</span>
                  <span>{rev.target_id}</span>
                </div>
                <p className="text-[15px] font-medium text-[#111111] flex items-start gap-2">
                  <AlertTriangle size={15} className="text-[#d97706] shrink-0 mt-0.5" />
                  {rev.reason}
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-[11.5px] font-medium border ${
                  rev.status === 'approved'
                    ? 'bg-[#15803d]/10 border-[#15803d]/30 text-[#166534]'
                    : rev.status === 'rejected'
                      ? 'bg-[#fff3f1] border-[#d92d20]/40 text-[#b42318]'
                      : 'bg-[#fff8ec] border-[#d97706]/40 text-[#b45309]'
                }`}
              >
                {rev.status}
              </span>
            </div>

            {rev.decision_note && (
              <p className="rounded-xl bg-[#fafafa] border border-black/8 px-4 py-2.5 text-[13px] text-[#333]">
                <strong>Decision note:</strong> {rev.decision_note}
              </p>
            )}

            {rev.status === 'pending' && (
              <div className="space-y-3 pt-2 border-t border-black/10">
                <textarea
                  rows={2}
                  value={notes[rev.id] ?? ''}
                  onChange={(e) => {
                    setNotes((prev) => ({ ...prev, [rev.id]: e.target.value }))
                    if (noteErrors[rev.id]) setNoteErrors((prev) => ({ ...prev, [rev.id]: '' }))
                  }}
                  placeholder="Required note explaining your decision…"
                  className="w-full rounded-2xl border border-black/18 bg-[#fafafa] px-4 py-2.5 text-[13px]"
                />
                {noteErrors[rev.id] && (
                  <p className="text-[12px] font-medium text-[#b42318]">{noteErrors[rev.id]}</p>
                )}
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => void decide(rev.id, 'approved')}
                    className="sp-pill-primary"
                  >
                    <CheckCircle2 size={14} /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void decide(rev.id, 'rejected')}
                    className="inline-flex items-center gap-1.5 min-h-[44px] rounded-full border border-black/20 px-6 text-[13px] font-medium hover:bg-black/5 cursor-pointer"
                  >
                    <XCircle size={14} /> Reject
                  </button>
                </div>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  )
}
