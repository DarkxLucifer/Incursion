import { useState } from 'react'
import { ChevronDown, ShieldCheck, ShieldAlert } from 'lucide-react'

const FAQS = [
  {
    q: 'What does a digital signature actually prove?',
    a: 'It proves only that the card came from the listed signer and has not changed since signing. It never proves complete mastery of a skill or that nobody helped the candidate.',
  },
  {
    q: 'Can someone cheat using a script or by pasting code?',
    a: 'Simple scripts show uniform timing gaps, zero retries, and high similarity — rules flag those automatically. Large pastes followed by real editing and passing tests go to a human reviewer instead of getting auto-rejected.',
  },
  {
    q: 'Are my name and college visible on the public card?',
    a: 'No. They are replaced with salted SHA-256 commitment hashes before signing, so the card still verifies while keeping identity hidden until you share a single-employer link.',
  },
  {
    q: 'What is Rings in this project?',
    a: 'Rings is the sponsor desktop app for Rogue Protocol RP-4. This prototype uses synthetic Rings-style sample logs and demo client-side Ed25519 signing, ready to plug into live Rings logs when a format is finalized.',
  },
  {
    q: 'Once I reveal my name to an employer, can they forward it?',
    a: 'Yes — cryptography cannot stop a human recipient from forwarding information they already received. We list that clearly as a limitation on every verification screen.',
  },
]

export function LimitsAndTrustSection() {
  const [openIdx, setOpenIdx] = useState<number | null>(0)

  return (
    <section
      id="limits"
      className="mx-auto max-w-[1200px] px-6 md:px-10 py-20 md:py-28 space-y-24"
    >
      {/* ── WHAT A SIGNATURE PROVES / DOES NOT PROVE ── */}
      <div className="space-y-10">
        <div className="space-y-3 max-w-[56ch]">
          <p className="font-mono text-[12px] uppercase tracking-[0.09em] text-[#6e6e6e]">
            Limits &amp; Trust Boundary
          </p>
          <h2 className="font-display text-[34px] md:text-[46px] font-medium tracking-[-0.035em] leading-[1.08] text-[#111111]">
            What signing proves — and what it does not<span className="text-[#ff4800]">.</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-[28px] border border-[#15803d]/30 bg-white p-8 md:p-10 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#15803d]/10 px-3.5 py-1.5 text-[12px] font-medium text-[#166534]">
              <ShieldCheck size={15} />
              What it proves
            </div>
            <ul className="space-y-3.5 text-[15px] leading-[1.55] text-[#222222]">
              <li className="flex gap-3">
                <span className="text-[#15803d] font-bold">✓</span>
                <span>The record came from the listed Ed25519 signer key.</span>
              </li>
              <li className="flex gap-3">
                <span className="text-[#15803d] font-bold">✓</span>
                <span>Not a single word, skill tag, or date changed after signing.</span>
              </li>
              <li className="flex gap-3">
                <span className="text-[#15803d] font-bold">✓</span>
                <span>Any revealed name or college matches its signed salted hash.</span>
              </li>
            </ul>
          </div>

          <div className="rounded-[28px] border border-black/12 bg-[#f3f2ee] p-8 md:p-10 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#ff4800]/12 px-3.5 py-1.5 text-[12px] font-medium text-[#b43600]">
              <ShieldAlert size={15} />
              What it does not prove
            </div>
            <ul className="space-y-3.5 text-[15px] leading-[1.55] text-[#333333]">
              <li className="flex gap-3">
                <span className="text-[#ff4800] font-bold">✕</span>
                <span>That the person completed the work completely unaided.</span>
              </li>
              <li className="flex gap-3">
                <span className="text-[#ff4800] font-bold">✕</span>
                <span>Full mastery of a skill beyond the consenting sessions shown.</span>
              </li>
              <li className="flex gap-3">
                <span className="text-[#ff4800] font-bold">✕</span>
                <span>That an employer cannot forward revealed fields afterward.</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Evidence Trust Levels strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
          {[
            {
              level: 'High',
              badge: 'bg-[#111111] text-white',
              title: 'Reproducible output',
              desc: 'Passing tests or verifiable artifact digests that a reviewer can re-run.',
            },
            {
              level: 'Medium',
              badge: 'bg-[#60a8c0]/18 text-[#174857]',
              title: 'Live-captured events',
              desc: 'Events captured by Rings and timestamped by a server as they occur.',
            },
            {
              level: 'Low',
              badge: 'bg-black/8 text-[#555555]',
              title: 'Uploaded or self-reported',
              desc: 'Manual logs or text claims without independent server timestamps.',
            },
          ].map((item) => (
            <div
              key={item.level}
              className="rounded-[24px] border border-black/10 bg-white p-6 space-y-2.5"
            >
              <span
                className={`inline-flex rounded-full px-3 py-1 text-[11.5px] font-medium ${item.badge}`}
              >
                {item.level} trust
              </span>
              <h3 className="font-display text-[20px] font-medium text-[#111111]">{item.title}</h3>
              <p className="text-[13.5px] leading-[1.5] text-[#555555]">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── FAQ ACCORDION ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-8 border-t border-black/12">
        <div className="lg:col-span-4 space-y-3">
          <p className="font-mono text-[12px] uppercase tracking-[0.09em] text-[#6e6e6e]">FAQ</p>
          <h2 className="font-display text-[32px] md:text-[40px] font-medium tracking-[-0.03em] leading-[1.1] text-[#111111]">
            Plain answers to tough questions.
          </h2>
        </div>

        <div className="lg:col-span-8 divide-y divide-black/12 border-t border-b border-black/12">
          {FAQS.map((faq, idx) => {
            const isOpen = openIdx === idx
            return (
              <div key={faq.q}>
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <span className="font-display text-[19px] md:text-[21px] font-medium text-[#111111]">
                    {faq.q}
                  </span>
                  <ChevronDown
                    size={18}
                    className={`shrink-0 text-[#666] transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-[#ff4800]' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="pb-5 pr-8 text-[14.5px] leading-[1.6] text-[#555555]">{faq.a}</p>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
