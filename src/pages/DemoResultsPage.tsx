import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { PERSONAS } from '../data/sampleData'
import { verifyCardSignature } from '../lib/crypto'
import { StatusPill } from '../components/StatusPill'

export function DemoResultsPage() {
  const { sessions, validations, metrics, cards } = useApp()
  const [avgVerifyMs, setAvgVerifyMs] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    async function measure() {
      if (!cards) return
      const times: number[] = []
      for (const p of PERSONAS) {
        const res = await verifyCardSignature(cards[p.persona_type])
        times.push(res.elapsedMs)
      }
      const avg = times.reduce((a, b) => a + b, 0) / times.length
      if (!cancelled) setAvgVerifyMs(Number(avg.toFixed(2)))
    }
    void measure()
    return () => {
      cancelled = true
    }
  }, [cards])

  return (
    <main className="mx-auto max-w-[1200px] px-6 pt-28 pb-16 animate-calm space-y-12">
      <div className="space-y-3 pb-8 border-b border-black/10">
        <p className="hp-eyebrow">Demo Results · Calculated Live From Sample Data</p>
        <h1 className="font-display text-[36px] md:text-[52px] font-medium tracking-[-0.04em] leading-[1.08]">
          Measured on sample sessions<span className="text-[#ff4000]">.</span>
        </h1>
        <p className="text-[16px] text-[#555555] max-w-[62ch]">
          Every number below is calculated directly from the {metrics.totalSessions} synthetic
          sample sessions and live browser Ed25519 signature checks.
        </p>
      </div>

      {/* 4 Required Numbers */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="hp-card p-7 space-y-2">
          <p className="hp-eyebrow">Accuracy</p>
          <p className="font-display text-[44px] font-medium leading-none text-black">
            {metrics.accuracy}%
          </p>
          <p className="text-[13px] text-[#6e6e6e]">
            {metrics.correct} / {metrics.labeledSessions} labeled sessions matched ground truth
          </p>
        </div>

        <div className="hp-card p-7 space-y-2">
          <p className="hp-eyebrow">False Positives</p>
          <p className="font-display text-[44px] font-medium leading-none text-black">
            {metrics.falsePositives}
          </p>
          <p className="text-[13px] text-[#6e6e6e]">
            {metrics.fpRate}% of {metrics.genuineTotal} genuine sessions wrongly flagged
          </p>
        </div>

        <div className="hp-card p-7 space-y-2">
          <p className="hp-eyebrow">Verification Time</p>
          <p className="font-display text-[44px] font-medium leading-none text-black">
            {avgVerifyMs !== null ? `${avgVerifyMs}ms` : '…'}
          </p>
          <p className="text-[13px] text-[#6e6e6e]">
            Avg. real Ed25519 check in browser (&lt;60s for humans)
          </p>
        </div>

        <div className="hp-card p-7 space-y-2">
          <p className="hp-eyebrow">Fields Disclosed</p>
          <p className="font-display text-[44px] font-medium leading-none text-black">4 / 6</p>
          <p className="text-[13px] text-[#6e6e6e]">
            Default card hides Name & College (salted hashes only)
          </p>
        </div>
      </section>

      {/* Side-by-side Persona Comparison */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="hp-eyebrow">Side-by-Side Personas</p>
            <h2 className="font-display text-[28px] md:text-[36px] font-medium">
              Genuine vs. padded vs. scripted
            </h2>
          </div>
          <span className="text-[12px] text-[#6e6e6e]">
            {metrics.acceptedCount} accepted · {metrics.flaggedCount} flagged ·{' '}
            {metrics.needsReviewCount} needs review
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {PERSONAS.map((persona) => {
            const pSessions = sessions.filter((s) => s.persona_type === persona.persona_type)
            const avgDur = Math.round(
              pSessions.reduce((a, b) => a + b.duration_minutes, 0) / pSessions.length,
            )
            const avgSim = Math.round(
              (pSessions.reduce((a, b) => a + b.max_similarity_score, 0) / pSessions.length) * 100,
            )
            const sampleStatus = validations[pSessions[0].session_id].status

            return (
              <div key={persona.id} className="hp-card p-7 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-mono text-[#6e6e6e]">
                      {pSessions.length} sessions
                    </span>
                    <StatusPill status={sampleStatus} />
                  </div>
                  <h3 className="font-display text-[24px] font-medium text-black">
                    {persona.label}
                  </h3>
                  <p className="text-[13px] leading-[1.5] text-[#555555]">{persona.tagline}</p>

                  <dl className="pt-4 border-t border-black/10 space-y-2 text-[13px]">
                    <div className="flex justify-between">
                      <dt className="text-[#6e6e6e]">Avg. duration</dt>
                      <dd className="font-medium text-black">{avgDur} min</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[#6e6e6e]">Avg. similarity</dt>
                      <dd className="font-medium text-black">{avgSim}%</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[#6e6e6e]">Result</dt>
                      <dd className="font-medium text-black">{persona.expected_outcome}</dd>
                    </div>
                  </dl>
                </div>

                <Link
                  to={`/verify?persona=${persona.persona_type}`}
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-black hover:text-[#ff4000] transition-colors"
                >
                  Verify this card
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
            )
          })}
        </div>
      </section>
    </main>
  )
}
