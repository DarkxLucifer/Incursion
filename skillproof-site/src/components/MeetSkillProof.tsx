import { useRef } from 'react'
import { motion, useScroll, useTransform, useReducedMotion, type MotionValue } from 'framer-motion'

const SENTENCE =
  'Hiring should not depend on a college logo or a résumé anyone can polish with AI. SkillProof turns real, consenting work sessions into a tamper-evident card an employer can verify in under 60 seconds.'

function Word({
  word,
  index,
  total,
  progress,
  reduced,
}: {
  word: string
  index: number
  total: number
  progress: MotionValue<number>
  reduced: boolean | null
}) {
  const start = index / total
  const end = Math.min(1, start + 1 / Math.max(6, total * 0.45))
  const opacity = useTransform(progress, [start, end], [0.18, 1])

  const isAccent = word === 'SkillProof' || word === '60' || word === 'seconds.'

  return (
    <motion.span
      style={{ opacity: reduced ? 1 : opacity }}
      className={`inline-block mr-[0.26em] ${isAccent ? 'text-[#ff4800]' : 'text-[#111111]'}`}
    >
      {word}
    </motion.span>
  )
}

export function MeetSkillProof() {
  const sectionRef = useRef<HTMLElement | null>(null)
  const reduced = useReducedMotion()
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 0.82', 'end 0.45'],
  })

  const words = SENTENCE.split(' ')

  return (
    <section
      id="meet"
      ref={sectionRef}
      className="mx-auto max-w-[1200px] px-6 md:px-10 py-24 md:py-32"
    >
      <div className="border-t border-black/12 pt-16 md:pt-20 space-y-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="font-mono text-[12px] uppercase tracking-[0.09em] text-[#6e6e6e]">
            Meet SkillProof
          </p>
          <span className="font-mono text-[12px] text-[#6e6e6e]">
            One record. Checked honestly.
          </span>
        </div>

        {/* Word-by-word scroll reveal headline */}
        <h2 className="font-display text-[30px] sm:text-[40px] md:text-[50px] font-medium tracking-[-0.036em] leading-[1.16] max-w-[26ch]">
          {words.map((w, i) => (
            <Word
              key={`${w}-${i}`}
              word={w}
              index={i}
              total={words.length}
              progress={scrollYProgress}
              reduced={reduced}
            />
          ))}
        </h2>

        {/* Honest, verifiable design facts (no invented stats or testimonials) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 border-t border-black/12 pt-10 gap-8 sm:gap-0">
          {[
            {
              value: '< 60s',
              label: 'Employer verification flow',
              note: 'One screen with clear Genuine or Changed banner.',
            },
            {
              value: 'Ed25519',
              label: 'Real tamper-evident signing',
              note: 'Change a single word and verification fails immediately.',
            },
            {
              value: 'Hidden',
              label: 'Name & college by default',
              note: 'Revealed only when you share a scoped link with one employer.',
            },
          ].map((item, idx) => (
            <div
              key={item.value}
              className={`space-y-1.5 ${
                idx > 0 ? 'sm:border-l sm:border-black/12 sm:pl-8' : ''
              } sm:pr-8`}
            >
              <p className="font-display text-[32px] md:text-[38px] font-medium tracking-[-0.03em] text-[#111111]">
                {item.value}
              </p>
              <p className="text-[14px] font-medium text-[#111111]">{item.label}</p>
              <p className="text-[13px] text-[#666666] leading-relaxed">{item.note}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
