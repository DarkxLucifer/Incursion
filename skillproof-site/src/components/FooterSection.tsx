import { Link } from 'react-router-dom'

export function FooterSection() {
  return (
    <>
      {/* Final CTA Card */}
      <section className="mx-auto max-w-[1200px] px-6 md:px-10 pt-8 pb-20">
        <div className="rounded-[34px] border border-black/10 bg-white px-8 py-16 md:py-24 text-center space-y-6">
          <p className="font-mono text-[12px] uppercase tracking-[0.09em] text-[#6e6e6e]">
            Try the prototype
          </p>
          <h2 className="font-display text-[34px] md:text-[50px] font-medium tracking-[-0.038em] leading-[1.06] text-[#111111] max-w-[18ch] mx-auto">
            Ready to verify real work in 60 seconds<span className="text-[#ff4800]">?</span>
          </h2>
          <p className="text-[15px] text-[#555555] max-w-[46ch] mx-auto">
            Watch the interactive 24-second demo above, pause on any chapter, or test editing a
            single word to watch the seal crack open.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/verify" className="sp-pill-primary px-8">
              Verify a card
            </Link>
            <Link
              to="/verify?tab=dashboard"
              className="inline-flex items-center justify-center min-h-[44px] px-7 rounded-full border border-black/20 text-[13px] font-medium text-[#111111] hover:bg-black/5 transition-colors"
            >
              Create my skill card
            </Link>
          </div>
          <p className="text-[12px] text-[#777777] pt-1">
            Sample data · Client-side Ed25519 demo signing · Privacy-first by default.
          </p>
        </div>
      </section>

      {/* Atmospheric Horizon Transition Band (mirrors humbleops.com Screenshot 1!) */}
      <div className="relative w-full overflow-hidden h-[170px] md:h-[220px] bg-[#fafafa]">
        <svg
          viewBox="0 0 1440 220"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="sp-horizon-fade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fafafa" />
              <stop offset="38%" stopColor="#1b2230" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#000000" />
            </linearGradient>
          </defs>
          <rect width="1440" height="220" fill="url(#sp-horizon-fade)" />
          {/* Architectural twin half-seal silhouettes peeking across the dark horizon */}
          <path d="M460 220A260 260 0 0 1 980 220Z" fill="#0d1016" />
          <path
            d="M570 220A150 150 0 0 1 870 220"
            stroke="#ff4800"
            strokeWidth="3"
            opacity="0.75"
            fill="none"
          />
          <rect x="650" y="138" width="140" height="82" fill="#0a0c10" opacity="0.85" />
          <line x1="0" y1="219" x2="1440" y2="219" stroke="#000000" strokeWidth="2" />
        </svg>
      </div>

      {/* Deep Black Minimal Footer */}
      <footer className="bg-[#000000] text-[#fafafa]">
        <div className="mx-auto max-w-[1200px] px-6 md:px-10 pt-10 pb-16 md:pt-14 md:pb-20">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-12 pb-16">
            <div className="md:col-span-8 space-y-6">
              <span className="font-display text-[20px] font-semibold tracking-[-0.03em] text-white inline-block">
                SkillProof<span className="text-[#ff4800]">.</span>
              </span>
              <h2 className="font-display text-[32px] md:text-[46px] font-medium tracking-[-0.032em] leading-[1.08] text-white">
                Proof Built From Work,
                <br />
                <span className="text-[#909090]">Verified in Seconds</span>{' '}
                <span className="text-[#ff4800]">.</span>
              </h2>
            </div>

            <div className="md:col-span-2 space-y-3">
              <p className="text-[12px] font-medium text-white">Product</p>
              <ul className="space-y-2.5 text-[13px] text-[#909090]">
                <li>
                  <a href="#hero" className="hover:text-white transition-colors">
                    Overview
                  </a>
                </li>
                <li>
                  <a href="#demo-video" className="hover:text-white transition-colors">
                    24s Demo
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-white transition-colors">
                    5-Step Flow
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2 space-y-3">
              <p className="text-[12px] font-medium text-white">Trust</p>
              <ul className="space-y-2.5 text-[13px] text-[#909090]">
                <li>
                  <a href="#meet" className="hover:text-white transition-colors">
                    Meet SkillProof
                  </a>
                </li>
                <li>
                  <a href="#limits" className="hover:text-white transition-colors">
                    Limits &amp; FAQ
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="border-l border-r border-white/15 px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[12px] text-[#909090]">
            <p>
              SkillProof · RP-4 Rogue Protocol · Built with synthetic sample data and demo
              client-side Ed25519 signing.
            </p>
            <p className="text-[#c0c0c0]">No tracking · Privacy-first by default</p>
          </div>
        </div>
      </footer>
    </>
  )
}
