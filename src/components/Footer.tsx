import { Link } from 'react-router-dom'

export function Footer() {
  return (
    <footer className="bg-[#000000] text-[#fafafa]">
      <div className="mx-auto max-w-[1200px] px-6 pt-12 pb-16 md:pt-16 md:pb-20">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 pb-16">
          <div className="md:col-span-8 space-y-6">
            <span
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#ff4000]"
              aria-hidden="true"
            >
              <span className="h-3.5 w-5 rounded-b-full border-b-[3px] border-white" />
            </span>
            <h2 className="font-display text-[32px] md:text-[44px] font-medium tracking-[-0.03em] leading-[1.1] text-white">
              Proof Built From Real Work,
              <br />
              <span className="text-[#909090]">Verified in Seconds</span>{' '}
              <span className="text-[#ff4000]">.</span>
            </h2>
          </div>

          <div className="md:col-span-2 space-y-3">
            <p className="text-[12px] font-medium text-white">Product</p>
            <ul className="space-y-2.5 text-[13px] text-[#909090]">
              <li>
                <Link to="/verify" className="hover:text-white transition-colors">
                  Verify a card
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="hover:text-white transition-colors">
                  My Dashboard
                </Link>
              </li>
              <li>
                <Link to="/review" className="hover:text-white transition-colors">
                  Review Queue
                </Link>
              </li>
              <li>
                <Link to="/results" className="hover:text-white transition-colors">
                  Demo Results
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <p className="text-[12px] font-medium text-white">Trust</p>
            <ul className="space-y-2.5 text-[13px] text-[#909090]">
              <li>
                <Link to="/how-it-works" className="hover:text-white transition-colors">
                  How it works
                </Link>
              </li>
              <li>
                <Link to="/how-it-works#limits" className="hover:text-white transition-colors">
                  Limitations
                </Link>
              </li>
              <li>
                <Link to="/how-it-works#checks" className="hover:text-white transition-colors">
                  Gaming checks
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom strip framed with subtle vertical rails like Screenshot 1 */}
        <div className="border-l border-r border-white/15 px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[12px] text-[#909090]">
          <p>
            SkillProof · RP-4 Rogue Protocol · Synthetic sample data & demo client-side Ed25519
            signing.
          </p>
          <p className="text-[#c0c0c0]">Privacy-first by default</p>
        </div>
      </div>
    </footer>
  )
}
