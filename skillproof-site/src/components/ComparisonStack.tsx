const STACK_CARDS = [
  {
    num: '01',
    topic: 'Résumés',
    today: 'Anyone can type “Python expert” on a PDF and send it out. Nothing ties the claim to real work.',
    withSp: 'Every skill tag links to consenting work sessions, edit history, and passing output digests.',
  },
  {
    num: '02',
    topic: 'Portfolios',
    today: 'Finished repos look polished, but employers cannot tell if code was pasted in one burst or built iteratively.',
    withSp: 'Timing checks, error-and-retry logs, and hash chains show the real process behind the output.',
  },
  {
    num: '03',
    topic: 'Certificates',
    today: 'Course badges prove attendance or quiz memory — rarely how you solve messy engineering problems.',
    withSp: 'Records capture actual debugging, tests fixed, and workflows completed inside real sessions.',
  },
  {
    num: '04',
    topic: 'Coding tests',
    today: 'Timed puzzle interviews favor test-takers and add stress while ignoring everyday engineering habits.',
    withSp: 'Your everyday verified work speaks alongside interviews, giving lesser-known graduates a fair start.',
  },
  {
    num: '05',
    topic: 'AI-made work',
    today: 'AI makes fabricated portfolios effortless, so hiring managers increasingly discount self-reported claims.',
    withSp: 'Rules flag scripts, padding, and high similarity — while sending genuinely ambiguous cases to a human.',
  },
  {
    num: '06',
    topic: 'Privacy',
    today: 'Résumés expose your name, college, and phone number upfront before your skills are even read.',
    withSp: 'Name and college stay hidden as salted SHA-256 commitments until you reveal them to one employer.',
  },
]

export function ComparisonStack() {
  return (
    <section className="mx-auto max-w-[1200px] px-6 md:px-10 py-20 md:py-28 space-y-24">
      {/* ── STICKY STACKING "TODAY / WITH SKILLPROOF" CARDS ── */}
      <div className="space-y-12">
        <div className="space-y-3 max-w-[54ch]">
          <p className="font-mono text-[12px] uppercase tracking-[0.09em] text-[#6e6e6e]">
            Today vs. With SkillProof
          </p>
          <h2 className="font-display text-[34px] md:text-[46px] font-medium tracking-[-0.035em] leading-[1.08] text-[#111111]">
            Six problems hiring still ignores<span className="text-[#ff4800]">.</span>
          </h2>
        </div>

        <div className="space-y-6 pb-8">
          {STACK_CARDS.map((card, idx) => (
            <article
              key={card.topic}
              style={{ top: `${88 + idx * 14}px`, zIndex: idx + 1 }}
              className="sticky rounded-[28px] border border-black/12 bg-white overflow-hidden shadow-[0_-6px_28px_rgba(0,0,0,0.04)]"
            >
              <div className="grid grid-cols-1 md:grid-cols-12">
                {/* Topic label column */}
                <div className="md:col-span-3 p-6 md:p-8 border-b md:border-b-0 md:border-r border-black/10 flex md:flex-col justify-between items-baseline md:items-start gap-2 bg-[#fafafa]">
                  <span className="font-mono text-[12px] text-[#ff4800]">{card.num} / 06</span>
                  <h3 className="font-display text-[26px] md:text-[30px] font-medium tracking-[-0.03em] text-[#111111]">
                    {card.topic}
                  </h3>
                </div>

                {/* Today */}
                <div className="md:col-span-4 p-6 md:p-8 bg-[#f4f4f1] border-b md:border-b-0 md:border-r border-black/10 space-y-2.5">
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#777777]">
                    Today
                  </p>
                  <p className="text-[15px] leading-[1.55] text-[#444444]">{card.today}</p>
                </div>

                {/* With SkillProof */}
                <div className="md:col-span-5 p-6 md:p-8 bg-white space-y-2.5">
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#ff4800] font-medium">
                    With SkillProof
                  </p>
                  <p className="text-[15px] leading-[1.55] text-[#111111] font-medium">
                    {card.withSp}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* ── HUMBLEOPS-STYLE VERMILION COMPARISON MATRIX ── */}
      <div className="space-y-12 pt-8">
        <div className="text-center max-w-[66ch] mx-auto space-y-5">
          <h2 className="font-display text-[32px] md:text-[46px] font-medium tracking-[-0.035em] leading-[1.08] text-[#111111]">
            Why SkillProof Is Safer —
            <br />
            and More Honest Than the Alternatives
          </h2>
          <p className="border-l border-r border-black/15 px-6 md:px-10 py-1 text-[14.5px] leading-[1.55] text-[#555555] mx-auto max-w-[56ch]">
            A signed record is not magic. It beats self-reported signals because every claim links
            back to evidence, checks are transparent, and limits are stated upfront.
          </p>
        </div>

        <div className="overflow-x-auto pt-3">
          <table className="w-full min-w-[740px] border-collapse text-left text-[13.5px]">
            <thead>
              <tr>
                <th className="p-5 w-[22%]" />
                <th className="p-6 bg-[#ff4800] text-white rounded-t-[20px] text-center font-display text-[20px] font-medium w-[26%]">
                  SkillProof
                </th>
                <th className="p-5 font-display text-[17px] font-medium text-[#111111] text-center w-[18%]">
                  Self-Reported
                  <br />
                  Résumé
                </th>
                <th className="p-5 font-display text-[17px] font-medium text-[#111111] text-center w-[17%]">
                  Unverified
                  <br />
                  Portfolio
                </th>
                <th className="p-5 font-display text-[17px] font-medium text-[#111111] text-center w-[17%]">
                  College Name
                  <br />
                  Only
                </th>
              </tr>
            </thead>
            <tbody className="bg-white">
              {[
                [
                  'Evidence source',
                  'Consenting session logs + linked test outputs',
                  'Typed claims with no trail',
                  'Links anyone can fork',
                  'Degree & GPA proxy',
                ],
                [
                  'Tamper check',
                  'Real Ed25519 signature — edited card fails',
                  'Editable PDF anytime',
                  'No signature check',
                  'Manual registrar email',
                ],
                [
                  'Gaming checks',
                  'Flags scripts, padding & broken hash chains',
                  'None',
                  'None',
                  'Ignores real work',
                ],
                [
                  'Uncertain cases',
                  'Human review queue with required note',
                  'Not checked',
                  'Not checked',
                  'Auto-filtered out',
                ],
                [
                  'Privacy control',
                  'Name & college hidden until you reveal',
                  'All identity exposed',
                  'Public identity',
                  'Biased by college first',
                ],
                [
                  'Stated limits',
                  'Clearly states what signing does not prove',
                  'Rarely mentioned',
                  'Rarely mentioned',
                  'Assumed proxy for skill',
                ],
              ].map(([label, sp, res, port, col], idx, arr) => {
                const isLast = idx === arr.length - 1
                return (
                  <tr key={label} className="border-t border-black/10">
                    <td
                      className={`p-5 font-medium text-[#111111] border-l border-black/10 ${
                        isLast ? 'rounded-bl-[16px] border-b border-black/10' : ''
                      }`}
                    >
                      {label}
                    </td>
                    <td
                      className={`p-5 bg-[#ff4800] text-white font-medium border-t border-white/20 ${
                        isLast ? 'rounded-b-[16px]' : ''
                      }`}
                    >
                      {sp}
                    </td>
                    <td
                      className={`p-5 text-[#666666] border-r border-black/10 ${
                        isLast ? 'border-b border-black/10' : ''
                      }`}
                    >
                      {res}
                    </td>
                    <td
                      className={`p-5 text-[#666666] border-r border-black/10 ${
                        isLast ? 'border-b border-black/10' : ''
                      }`}
                    >
                      {port}
                    </td>
                    <td
                      className={`p-5 text-[#666666] border-r border-black/10 ${
                        isLast ? 'rounded-br-[16px] border-b border-black/10' : ''
                      }`}
                    >
                      {col}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
