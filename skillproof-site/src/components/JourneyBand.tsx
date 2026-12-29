import { motion, useReducedMotion } from 'framer-motion'

const EASE = [0.22, 1, 0.36, 1] as const

export function JourneyBand() {
  const reduced = useReducedMotion()

  return (
    <section className="mx-auto max-w-[1200px] px-6 md:px-10 py-14 md:py-20">
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ duration: 0.55, ease: EASE }}
        className="rounded-[32px] border border-black/12 bg-[#f3f2ee] overflow-hidden p-8 md:p-12 space-y-8"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="font-mono text-[12px] uppercase tracking-[0.09em] text-[#6e6e6e]">
              Classroom to Workplace
            </p>
            <h2 className="font-display text-[28px] md:text-[38px] font-medium tracking-[-0.03em] leading-[1.1] text-[#111111]">
              Great work speaks louder than a college name<span className="text-[#ff4800]">.</span>
            </h2>
          </div>
          <p className="text-[14px] text-[#555555] max-w-[38ch]">
            A consenting student session travels through checks and signing — arriving as a clear,
            verifiable signal on a hiring manager&apos;s desk.
          </p>
        </div>

        {/* Original layered editorial SVG panorama */}
        <div className="rounded-[24px] border border-black/10 bg-[#fafafa] overflow-hidden">
          <svg
            viewBox="0 0 1080 280"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-auto"
            role="img"
            aria-label="Illustrated journey from a student desk through the SkillProof orange seal bridge to a calm hiring manager desk"
          >
            {/* Horizon backdrop */}
            <rect width="1080" height="280" fill="#fafafa" />
            <circle cx="540" cy="145" r="108" fill="#ff4800" opacity="0.09" />
            <line x1="40" y1="226" x2="1040" y2="226" stroke="rgba(17,17,17,0.14)" strokeWidth="1.5" />

            {/* Curved dotted transport arc linking classroom -> workplace */}
            <path
              d="M270 142 C410 56, 670 56, 810 142"
              stroke="#ff4800"
              strokeWidth="2"
              strokeDasharray="6 8"
              opacity="0.7"
            />

            {/* LEFT: Classroom / Dorm Desk */}
            <g transform="translate(80, 74)">
              <rect x="0" y="138" width="220" height="14" rx="4" fill="#dfddd7" />
              <rect x="20" y="152" width="10" height="24" fill="#cbc8c0" />
              <rect x="190" y="152" width="10" height="24" fill="#cbc8c0" />
              {/* Books stack */}
              <rect x="22" y="114" width="44" height="24" rx="3" fill="#60a8c0" opacity="0.6" />
              <rect x="26" y="100" width="36" height="14" rx="3" fill="#d8d6cf" />
              {/* Student silhouette */}
              <circle cx="116" cy="58" r="21" fill="#d9a17a" />
              <path d="M95 54C96 36 112 31 128 36C137 39 140 48 138 58C130 48 112 45 95 54Z" fill="#171717" />
              <path d="M84 138C86 96 102 84 120 84C138 84 150 96 154 138H84Z" fill="#212c32" />
              {/* Laptop */}
              <path d="M148 138L164 94H172L156 138Z" fill="#171717" />
              <rect x="128" y="134" width="46" height="6" rx="2" fill="#a8a8a3" />
              <text x="110" y="198" textAnchor="middle" fontSize="13" fontWeight="500" fontFamily="Geist, sans-serif" fill="#444">
                Student Session
              </text>
            </g>

            {/* CENTER: SkillProof Seal Bridge */}
            <g transform="translate(540, 118)">
              <circle cx="0" cy="0" r="52" fill="#ffffff" stroke="rgba(17,17,17,0.12)" strokeWidth="1.5" />
              <circle cx="0" cy="0" r="36" fill="#ff4800" />
              <circle cx="0" cy="0" r="28" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="1.5" strokeDasharray="4 4" />
              <path d="M-11 0.5L-3.5 8L12 -8" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              <text x="0" y="76" textAnchor="middle" fontSize="12" fontFamily="Geist Mono, monospace" fill="#ff4800">
                CHECKED &amp; SIGNED
              </text>
              <text x="0" y="154" textAnchor="middle" fontSize="13" fontWeight="500" fontFamily="Geist, sans-serif" fill="#444">
                Name &amp; College Hidden
              </text>
            </g>

            {/* RIGHT: Calm Hiring Manager Desk */}
            <g transform="translate(780, 74)">
              <rect x="0" y="138" width="220" height="14" rx="4" fill="#dfddd7" />
              <rect x="20" y="152" width="10" height="24" fill="#cbc8c0" />
              <rect x="190" y="152" width="10" height="24" fill="#cbc8c0" />
              {/* Monitor showing green Genuine badge */}
              <rect x="34" y="66" width="84" height="58" rx="8" fill="#171717" />
              <rect x="40" y="72" width="72" height="46" rx="4" fill="#ffffff" />
              <rect x="48" y="81" width="38" height="10" rx="5" fill="rgba(21,128,61,0.16)" />
              <text x="53" y="89" fontSize="6.8" fontWeight="600" fontFamily="Geist, sans-serif" fill="#166534">
                ✓ Genuine
              </text>
              <rect x="48" y="96" width="52" height="4" rx="2" fill="#e5e5e3" />
              <rect x="48" y="104" width="36" height="4" rx="2" fill="#e5e5e3" />
              <rect x="71" y="124" width="10" height="14" fill="#b8b8b3" />
              {/* Hiring manager */}
              <circle cx="154" cy="58" r="21" fill="#e5b795" />
              <path d="M132 54C135 37 150 32 166 37C175 40 176 50 174 58C164 49 148 48 132 54Z" fill="#2d2624" />
              <path d="M122 138C126 96 138 84 156 84C174 84 188 96 190 138H122Z" fill="#374147" />
              {/* Plant */}
              <path d="M192 122C184 114 186 102 194 100C196 108 196 116 192 122Z" fill="#60a8c0" />
              <rect x="184" y="122" width="18" height="16" rx="2" fill="#cfccc5" />
              <text x="110" y="198" textAnchor="middle" fontSize="13" fontWeight="500" fontFamily="Geist, sans-serif" fill="#444">
                Verified in &lt; 60s
              </text>
            </g>
          </svg>
        </div>
      </motion.div>
    </section>
  )
}
