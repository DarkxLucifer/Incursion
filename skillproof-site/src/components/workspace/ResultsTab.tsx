import { useEffect, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { PERSONAS } from '../../data/sampleData'
import { verifyCardSignature } from '../../lib/crypto'
import type { PersonaType } from '../../lib/types'
import { StatusChip } from './StatusChips'

export function ResultsTab({ onOpenPersona }: { onOpenPersona: (p: PersonaType) => void }) {
  const { sessions, validations, metrics, cards } = useApp()
  const [avgVerifyMs, setAvgVerifyMs] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    async function run() {
      if (!cards) return
      const times: number[] = []
      for (const p of PERSONAS) {
        const res = await verifyCardSignature(cards[p.persona_type])
        times.push(res.elapsedMs)
      }
      if (!cancelled) {
        setAvgVerifyMs(Number((times.reduce((a, b) => a + b, 0) / times.length).toFixed(2)))
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [cards])

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6e6e6e]">
          Demo Results · Calculated Live From {metrics.totalSessions} Sample Sessions
        </p>
        <h1 className="font-display text-[30px] md:text-[38px] font-medium tracking-[-0.035em] text-[#111111] mt-1">
          Measured results<span className="text-[#ff4800]">.</span>
        </h1>
      </div>

      {/* 4 Required KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: 'Accuracy',
            val: `${metrics.accuracy}%`,
            sub: `${metrics.correct} / ${metrics.labeledSessions} labeled matched`,
          },
          {
            label: 'False positives',
            val: `${metrics.falsePositives}`,
            sub: `${metrics.fpRate}% of ${metrics.genuineTotal} genuine sessions`,
          },
          {
            label: 'Verify time',
            val: avgVerifyMs !== null ? `${avgVerifyMs}ms` : '…',
            sub: 'Avg real Ed25519 check (<60s human)',
          },
          {
            label: 'Fields disclosed',
            val: '4 / 6',
            sub: 'Name & college hidden by default',
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-[24px] border border-black/10 bg-white p-6 space-y-1.5"
          >
            <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#6e6e6e]">
              {kpi.label}
            </p>
            <p className="font-display text-[38px] font-medium tracking-[-0.03em] text-[#111111] leading-none">
              {kpi.val}
            </p>
            <p className="text-[12.5px] text-[#666]">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Side-by-side personas */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
            <div
              key={persona.id}
              className="rounded-[24px] border border-black/10 bg-white p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11.5px] text-[#6e6e6e]">
                    {pSessions.length} sessions
                  </span>
                  <StatusChip status={sampleStatus} />
                </div>
                <h2 className="font-display text-[22px] font-medium text-[#111111]">
                  {persona.label}
                </h2>
                <p className="text-[13.5px] text-[#555]">{persona.tagline}</p>
                <div className="grid grid-cols-3 gap-3 pt-3 border-t border-black/10 text-[12px]">
                  <div>
                    <p className="text-[#777]">Avg duration</p>
                    <p className="font-medium text-[#111111]">{avgDur} min</p>
                  </div>
                  <div>
                    <p className="text-[#777]">Avg similarity</p>
                    <p className="font-medium text-[#111111]">{avgSim}%</p>
                  </div>
                  <div>
                    <p className="text-[#777]">Outcome</p>
                    <p className="font-medium text-[#111111]">{persona.expected_outcome}</p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenPersona(persona.persona_type)}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#111111] hover:text-[#ff4800] cursor-pointer"
              >
                Open {persona.label} card
                <ArrowRight size={14} />
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
