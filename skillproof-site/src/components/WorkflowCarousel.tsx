import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, ArrowRight } from 'lucide-react'

const EASE = [0.22, 1, 0.36, 1] as const

interface StepItem {
  num: string
  title: string
  headline: string
  copy: string
  visual: 'collect' | 'check' | 'review' | 'sign' | 'share'
}

const STEPS: StepItem[] = [
  {
    num: '01',
    title: 'Collect',
    headline: 'You decide which sessions count.',
    copy: 'Only work sessions you explicitly approve are read. Local usernames and private folder paths are stripped before anything leaves your device.',
    visual: 'collect',
  },
  {
    num: '02',
    title: 'Check',
    headline: 'Transparent rules flag obvious gaming.',
    copy: 'Deterministic checks look for robotic timing gaps, padded idle hours, broken hash chains, and copied blocks — easy to explain, never a black box.',
    visual: 'check',
  },
  {
    num: '03',
    title: 'Review',
    headline: 'Uncertain work goes to a human.',
    copy: 'Real developers paste templates too. When evidence is borderline, the session enters a review queue where a person reads the timeline and adds a note.',
    visual: 'review',
  },
  {
    num: '04',
    title: 'Sign',
    headline: 'Tamper-evident seal with salted privacy.',
    copy: 'Approved claims are canonicalized and signed with Ed25519. Your name and college stay out of the public payload as salted SHA-256 commitments.',
    visual: 'sign',
  },
  {
    num: '05',
    title: 'Share',
    headline: 'One QR card. Checked in seconds.',
    copy: 'Employers see verified status, trust level, and plain-language summary in English or Hindi — with honest limits stated right beside the seal.',
    visual: 'share',
  },
]

function StepVisual({ type }: { type: StepItem['visual'] }) {
  if (type === 'collect') {
    return (
      <div className="w-full max-w-[340px] space-y-2.5">
        {[
          { label: 'JWT auth fix · 42m', on: true },
          { label: 'SQLite migration · 55m', on: true },
          { label: 'Personal notes folder', on: false },
        ].map((item) => (
          <div
            key={item.label}
            className={`rounded-2xl border px-4 py-3 flex items-center justify-between text-[13px] ${
              item.on
                ? 'bg-white border-black/15 text-[#111111]'
                : 'bg-[#f4f4f1] border-black/8 text-[#888] line-through'
            }`}
          >
            <span className="font-medium">{item.label}</span>
            <span
              className={`h-4 w-4 rounded-full ${
                item.on ? 'bg-[#ff4800]' : 'border border-black/20'
              }`}
            />
          </div>
        ))}
      </div>
    )
  }

  if (type === 'check') {
    return (
      <div className="w-full max-w-[340px] space-y-2.5 font-mono text-[12px]">
        <div className="rounded-2xl border border-black/12 bg-white px-4 py-3 flex justify-between">
          <span>hash_chain</span>
          <span className="text-[#166534] font-medium">PASS</span>
        </div>
        <div className="rounded-2xl border border-black/12 bg-white px-4 py-3 flex justify-between">
          <span>timing_variance</span>
          <span className="text-[#166534] font-medium">0.41 OK</span>
        </div>
        <div className="rounded-2xl border border-[#d97706]/50 bg-[#fff8ec] px-4 py-3 flex justify-between">
          <span>paste_plus_edits</span>
          <span className="text-[#b45309] font-medium">REVIEW</span>
        </div>
      </div>
    )
  }

  if (type === 'review') {
    return (
      <div className="w-full max-w-[340px] rounded-2xl border border-black/12 bg-white p-5 space-y-3">
        <div className="flex items-center justify-between text-[11px] font-mono text-[#6e6e6e]">
          <span>QUEUE · rb-401</span>
          <span className="text-[#b45309]">BORDERLINE</span>
        </div>
        <p className="text-[13px] text-[#333] leading-relaxed">
          “Boilerplate pasted early, then refactored with 12 passing unit tests.”
        </p>
        <div className="flex gap-2">
          <span className="rounded-full bg-[#111111] px-4 py-1.5 text-[11.5px] font-medium text-white">
            Approve
          </span>
          <span className="rounded-full border border-black/15 px-4 py-1.5 text-[11.5px] text-[#666]">
            Reject
          </span>
        </div>
      </div>
    )
  }

  if (type === 'sign') {
    return (
      <div className="w-full max-w-[340px] rounded-2xl border border-black/12 bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-mono text-[#6e6e6e]">ED25519 SEAL</span>
          <span className="h-7 w-7 rounded-full bg-[#ff4800] text-white flex items-center justify-center text-[12px] font-bold">
            ✓
          </span>
        </div>
        <p className="font-mono text-[11px] text-[#444] break-all bg-[#f7f7f5] rounded-xl p-3 border border-black/8">
          name: sha256(9f4a…c21)
          <br />
          college: sha256(3b7e…8d0)
        </p>
        <p className="text-[11.5px] text-[#666]">Salted commitments keep identity private.</p>
      </div>
    )
  }

  return (
    <div className="w-full max-w-[340px] rounded-2xl border border-black/12 bg-white p-5 flex items-center gap-5">
      <div className="grid grid-cols-5 gap-1 p-2.5 rounded-xl bg-[#fafafa] border border-black/10 shrink-0">
        {[1,1,1,0,1, 1,0,1,1,0, 1,1,1,0,1, 0,1,0,1,1, 1,0,1,1,1].map((bit, i) => (
          <span
            key={i}
            className={`h-3 w-3 rounded-[2px] ${bit ? 'bg-[#111111]' : 'bg-black/8'}`}
          />
        ))}
      </div>
      <div className="space-y-1.5">
        <span className="inline-flex rounded-full bg-[#15803d]/12 border border-[#15803d]/30 px-2.5 py-0.5 text-[11px] font-medium text-[#166534]">
          ✓ Genuine
        </span>
        <p className="font-display text-[17px] font-medium text-[#111111]">Ready in 0.8ms</p>
        <p className="text-[11.5px] text-[#666]">EN / हिन्दी summary included.</p>
      </div>
    </div>
  )
}

export function WorkflowCarousel() {
  const [index, setIndex] = useState(0)
  const [dir, setDir] = useState(1)
  const reduced = useReducedMotion()

  const current = STEPS[index]

  const go = (next: number) => {
    const wrapped = (next + STEPS.length) % STEPS.length
    setDir(next > index ? 1 : -1)
    setIndex(wrapped)
  }

  return (
    <section
      id="how-it-works"
      className="mx-auto max-w-[1200px] px-6 md:px-10 py-20 md:py-28"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
        <div className="space-y-3">
          <p className="font-mono text-[12px] uppercase tracking-[0.09em] text-[#6e6e6e]">
            5-Step Workflow
          </p>
          <h2 className="font-display text-[34px] md:text-[46px] font-medium tracking-[-0.035em] leading-[1.08] text-[#111111]">
            From real work to a
            <br />
            verified card<span className="text-[#ff4800]">.</span>
          </h2>
        </div>

        {/* Arrow controls */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => go(index - 1)}
            aria-label="Previous step"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-black/15 text-[#111111] hover:bg-black/5 transition-colors cursor-pointer"
          >
            <ArrowLeft size={16} />
          </button>
          <button
            type="button"
            onClick={() => go(index + 1)}
            aria-label="Next step"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#111111] text-white hover:bg-[#2a2a2a] transition-colors cursor-pointer"
          >
            <ArrowRight size={16} />
          </button>
        </div>
      </div>

      {/* Step selector strip */}
      <div
        role="tablist"
        aria-label="SkillProof workflow steps"
        className="grid grid-cols-5 border-t border-black/12 mb-8"
      >
        {STEPS.map((step, i) => {
          const active = i === index
          return (
            <button
              key={step.num}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setDir(i > index ? 1 : -1)
                setIndex(i)
              }}
              className={`relative pt-4 pb-3 text-left transition-colors cursor-pointer ${
                active ? 'text-[#111111]' : 'text-[#888888] hover:text-[#333333]'
              }`}
            >
              <span
                className={`absolute top-[-1px] left-0 right-0 h-[2px] transition-colors ${
                  active ? 'bg-[#ff4800]' : 'bg-transparent'
                }`}
              />
              <span className="font-mono text-[11px] block">{step.num}</span>
              <span className="font-display text-[15px] md:text-[18px] font-medium block mt-0.5 truncate">
                {step.title}
              </span>
            </button>
          )
        })}
      </div>

      {/* Active Carousel Card */}
      <div className="rounded-[30px] border border-black/12 bg-white overflow-hidden min-h-[340px] flex items-center">
        <AnimatePresence mode="wait" custom={dir}>
          <motion.div
            key={current.num}
            initial={reduced ? false : { opacity: 0, x: dir * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduced ? undefined : { opacity: 0, x: dir * -24 }}
            transition={{ duration: 0.34, ease: EASE }}
            className="w-full grid grid-cols-1 md:grid-cols-12 gap-8 p-8 md:p-14 items-center"
          >
            <div className="md:col-span-6 space-y-4">
              <p className="font-mono text-[12px] text-[#ff4800]">
                STEP {current.num} / 05
              </p>
              <h3 className="font-display text-[28px] md:text-[36px] font-medium tracking-[-0.03em] leading-[1.12] text-[#111111]">
                {current.headline}
              </h3>
              <p className="text-[15.5px] leading-[1.6] text-[#555555] max-w-[46ch]">
                {current.copy}
              </p>
            </div>

            <div className="md:col-span-6 flex items-center justify-center rounded-[24px] bg-[#fafafa] border border-black/8 p-8 min-h-[230px]">
              <StepVisual type={current.visual} />
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  )
}
