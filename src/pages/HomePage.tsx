import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, EyeOff } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { StatusPill, TrustBadge } from '../components/StatusPill'

export function HomePage() {
  const { cards, signerKeyId } = useApp()
  const sampleCard = cards?.genuine
  const [heroTampered, setHeroTampered] = useState(false)

  return (
    <main className="animate-calm bg-[#fafafa] overflow-x-clip">
      {/* ── HERO: 3-column layout with original student + rising card illustration ── */}
      <section className="relative pt-28 md:pt-32 pb-0 overflow-hidden">
        <div className="mx-auto max-w-[1200px] px-6 relative z-10">
          {/* Three-column editorial row with thin vertical dividers */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-0 items-center lg:border-l lg:border-r lg:border-black/12">
            {/* Column 1 — Left: Big black headline with orange full stop */}
            <div className="lg:col-span-4 lg:px-8 lg:py-10 order-1">
              <h1 className="font-display text-[38px] md:text-[52px] font-medium tracking-[-0.048em] leading-[1.06] text-black">
                Show your work,
                <br />
                not just your
                <br />
                college<span className="text-[#ff4800]">.</span>
              </h1>
            </div>

            {/* Column 2 — Center: Original SVG illustration of student coding + rising verified card */}
            <div className="lg:col-span-4 lg:border-l lg:border-r lg:border-black/12 lg:px-6 lg:py-6 flex flex-col items-center order-2">
              <div className="relative w-full max-w-[340px]">
                {/* Floating interactive Skill Card rising from the laptop screen */}
                <div
                  className={`relative z-10 mx-auto w-[86%] rounded-[18px] border bg-[#fdfef8] px-4 py-3 transition-colors duration-200 ${
                    heroTampered ? 'border-[#d92d20]/50' : 'border-black/14'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#6e6e6e]">
                      Skill Card
                    </span>
                    <span
                      aria-live="polite"
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors duration-200 ${
                        heroTampered
                          ? 'bg-[#d92d20]/12 text-[#b42318] border border-[#d92d20]/35'
                          : 'bg-[#15803d]/10 text-[#166534] border border-[#15803d]/30'
                      }`}
                    >
                      {heroTampered ? '✕ Changed' : '✓ Genuine'}
                    </span>
                  </div>
                  <p className="text-[12.5px] font-medium text-black leading-snug">
                    Python APIs · 3 bugs fixed
                  </p>
                  <p
                    className={`text-[11px] mt-0.5 font-mono transition-colors duration-200 ${
                      heroTampered ? 'text-[#b42318]' : 'text-[#6e6e6e]'
                    }`}
                  >
                    {heroTampered
                      ? '+ "Principal Architect" (unsigned edit)'
                      : 'tests passed · signed by Ed25519'}
                  </p>
                </div>

                {/* Original SVG illustration: student coding at a laptop */}
                <svg
                  viewBox="0 0 340 205"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-full h-auto -mt-3"
                  role="img"
                  aria-label="Illustration of a student coding on a laptop while a verified SkillProof card rises from the screen"
                >
                  {/* Subtle rising dashed signal lines from screen to card */}
                  <line
                    x1="126"
                    y1="28"
                    x2="126"
                    y2="68"
                    stroke={heroTampered ? '#d92d20' : '#ff4800'}
                    strokeWidth="1.2"
                    strokeDasharray="3 4"
                    opacity="0.65"
                  />
                  <line
                    x1="214"
                    y1="28"
                    x2="214"
                    y2="68"
                    stroke={heroTampered ? '#d92d20' : '#ff4800'}
                    strokeWidth="1.2"
                    strokeDasharray="3 4"
                    opacity="0.65"
                  />

                  {/* Soft circular studio halo behind student */}
                  <circle cx="170" cy="118" r="76" fill="#f0f0f0" />

                  {/* Student torso (minimal line-art editorial style) */}
                  <path
                    d="M114 198C118 158 140 140 170 140C200 140 222 158 226 198"
                    fill="#ffffff"
                    stroke="#000000"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  {/* Collar / shirt detail */}
                  <path
                    d="M154 143L170 160L186 143"
                    stroke="#000000"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Student head & hair */}
                  <circle
                    cx="170"
                    cy="94"
                    r="23"
                    fill="#fdfef8"
                    stroke="#000000"
                    strokeWidth="1.8"
                  />
                  <path
                    d="M148 90C147 72 162 63 176 66C188 68 194 78 193 90C188 81 178 78 168 79C159 80 152 84 148 90Z"
                    fill="#000000"
                  />
                  {/* Glasses */}
                  <rect
                    x="156"
                    y="89"
                    width="11"
                    height="8"
                    rx="3"
                    stroke="#000000"
                    strokeWidth="1.4"
                  />
                  <rect
                    x="173"
                    y="89"
                    width="11"
                    height="8"
                    rx="3"
                    stroke="#000000"
                    strokeWidth="1.4"
                  />
                  <line x1="167" y1="93" x2="173" y2="93" stroke="#000000" strokeWidth="1.4" />
                  {/* Calm focused expression */}
                  <path
                    d="M166 105C168.5 107 171.5 107 174 105"
                    stroke="#000000"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />

                  {/* Laptop lid (open toward student, back facing viewer with orange accent seal) */}
                  <rect
                    x="108"
                    y="112"
                    width="124"
                    height="72"
                    rx="8"
                    fill="#171717"
                    stroke="#000000"
                    strokeWidth="1.8"
                  />
                  {/* Glowing subtle code lines peeking along top bezel */}
                  <rect x="118" y="122" width="38" height="3.5" rx="1.75" fill="#60a8c0" opacity="0.7" />
                  <rect x="162" y="122" width="24" height="3.5" rx="1.75" fill="#909090" opacity="0.55" />
                  <rect x="118" y="131" width="54" height="3.5" rx="1.75" fill="#909090" opacity="0.4" />

                  {/* Small SkillProof stamp badge on laptop lid */}
                  <circle
                    cx="170"
                    cy="152"
                    r="11"
                    fill={heroTampered ? '#d92d20' : '#ff4800'}
                  />
                  <path
                    d={
                      heroTampered
                        ? 'M166 148L174 156M174 148L166 156'
                        : 'M165.5 152.2L168.5 155.2L174.8 148.8'
                    }
                    stroke="#ffffff"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Laptop base / desk line */}
                  <path
                    d="M84 188H256C256 193.5 251.5 198 246 198H94C88.5 198 84 193.5 84 188Z"
                    fill="#e5e5e3"
                    stroke="#000000"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                  <line
                    x1="34"
                    y1="199"
                    x2="306"
                    y2="199"
                    stroke="#000000"
                    strokeWidth="1.2"
                    opacity="0.25"
                  />
                </svg>
              </div>
            </div>

            {/* Column 3 — Right: Exact problem & solution copy */}
            <div className="lg:col-span-4 lg:px-8 lg:py-10 space-y-3 order-3">
              <p className="text-[15px] font-semibold leading-[1.35] text-black">
                Anyone can write &ldquo;I know Python.&rdquo;
                <br />
                <span className="text-[#ff4800]">Now show it.</span>
              </p>
              <p className="text-[14.5px] leading-[1.55] text-[#555555]">
                SkillProof checks your real work sessions and turns them into a signed card an
                employer can verify in under 60 seconds.
              </p>
            </div>
          </div>

          {/* Below illustration: Create my skill card + Try editing this card toggle */}
          <div className="flex flex-col items-center gap-3 pt-8 pb-6 relative z-20">
            <Link to="/dashboard" className="hp-btn-primary px-7 text-[13px]">
              Create my skill card
            </Link>
            <button
              type="button"
              onClick={() => setHeroTampered((prev) => !prev)}
              className="text-[12.5px] font-medium text-[#555555] underline underline-offset-4 hover:text-[#ff4800] transition-colors cursor-pointer"
            >
              {heroTampered ? 'Restore original card' : 'Try editing this card'}
            </button>
          </div>
        </div>

        {/* Two orange half-seal shapes at the bottom corners */}
        <div className="relative mt-2 md:mt-4 h-[110px] md:h-[150px] mx-auto max-w-[1440px] overflow-hidden">
          {/* Left half-seal / stamp */}
          <div
            className="pointer-events-none absolute -left-[70px] md:-left-[60px] bottom-[-90px] md:bottom-[-110px] h-[200px] w-[200px] md:h-[260px] md:w-[260px] rounded-full bg-[#ff4800]"
            aria-hidden="true"
          >
            <div className="absolute inset-5 rounded-full border-2 border-dashed border-white/35" />
          </div>

          {/* Right half-seal / stamp */}
          <div
            className="pointer-events-none absolute -right-[70px] md:-right-[60px] bottom-[-90px] md:bottom-[-110px] h-[200px] w-[200px] md:h-[260px] md:w-[260px] rounded-full bg-[#ff4800]"
            aria-hidden="true"
          >
            <div className="absolute inset-5 rounded-full border-2 border-dashed border-white/35" />
          </div>

          {/* Subtle baseline rule */}
          <div
            className="absolute bottom-0 left-0 right-0 h-[1px] bg-black/10"
            aria-hidden="true"
          />
        </div>
      </section>

      {/* ── SAMPLE PROOF-OF-WORK CARD PREVIEW ── */}
      <section className="mx-auto max-w-[1200px] px-6 pt-16 pb-8">
        <div className="mx-auto max-w-[960px] rounded-[28px] border-[8px] md:border-[10px] border-black bg-[#fdfef8] overflow-hidden">
              {/* Top app bar */}
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-black/10 bg-[#f7f7f5]">
                <div className="flex items-center gap-2.5 text-[12px] text-[#555555] font-medium">
                  <span
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#ff4000]"
                    aria-hidden="true"
                  >
                    <span className="h-2 w-2.5 rounded-b-full border-b-[2px] border-white" />
                  </span>
                  <span className="text-black font-display font-medium">SkillProof</span>
                  <span className="text-[#c0c0c0]">/</span>
                  <span className="font-mono text-[11px] text-[#6e6e6e]">SP-GENUINE-2026</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#60a8c0]/15 border border-[#60a8c0]/40 px-2.5 py-0.5 text-[11px] font-medium text-[#174857]">
                    Sample data
                  </span>
                </div>
              </div>

              {/* Inner product preview */}
              <div className="p-6 md:p-10 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-7 space-y-5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#60a8c0]/50 bg-[#60a8c0]/12 px-3 py-1 text-[12px] font-medium text-[#174857]">
                      <CheckCircle2 size={14} aria-hidden="true" />
                      Ed25519 Signature Valid
                    </span>
                    <TrustBadge level="High" />
                    <StatusPill status="accepted" />
                  </div>

                  <p className="text-[15px] leading-[1.55] text-[#171717]">
                    {sampleCard?.payload.summary_en ??
                      'Over 6 consenting Rings work sessions (sample data), this worker built Python API fixes, automated a SQL cleanup workflow, and resolved authentication edge cases.'}
                  </p>

                  <div className="flex flex-wrap gap-2">
                    {(sampleCard?.payload.skills ?? [
                      'Python APIs',
                      'SQL & Databases',
                      'Workflow Automation',
                      'React & UI',
                      'Security & Testing',
                    ]).map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full bg-[#f0f0f0] border border-black/10 px-3 py-1 text-[12px] font-medium text-black"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="md:col-span-5 rounded-[20px] border border-black/10 bg-[#fafafa] p-5 space-y-3.5 text-[13px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#6e6e6e]">Candidate name</span>
                    <span className="inline-flex items-center gap-1 font-medium text-[#333]">
                      <EyeOff size={13} aria-hidden="true" /> Hidden
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#6e6e6e]">College</span>
                    <span className="inline-flex items-center gap-1 font-medium text-[#333]">
                      <EyeOff size={13} aria-hidden="true" /> Hidden
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-black/10">
                    <span className="text-[#6e6e6e]">Demo key</span>
                    <span className="font-mono text-[11px] text-black truncate max-w-[160px]">
                      {signerKeyId}
                    </span>
                  </div>
                  <Link
                    to="/verify?persona=genuine"
                    className="inline-flex items-center justify-center gap-1.5 w-full min-h-[40px] rounded-full bg-black text-white text-[12px] font-medium hover:bg-[#222] transition-colors mt-1"
                  >
                    Try tamper demo
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
      </section>

      {/* ── WORKFLOW TRIO (COLLECT, CHECK, SHARE) ── */}
      <section className="mx-auto max-w-[1200px] px-6 py-24 md:py-28">
        <div className="grid grid-cols-1 md:grid-cols-3 border-t border-b border-black/12">
          {[
            {
              num: '01',
              title: 'Collect',
              copy: 'Choose which work sessions SkillProof may read. Personal names and local paths are stripped first.',
              to: '/dashboard',
            },
            {
              num: '02',
              title: 'Check',
              copy: 'Simple rules flag robotic timing, padding, and edited logs. Borderline work goes to a human reviewer.',
              to: '/review',
            },
            {
              num: '03',
              title: 'Share',
              copy: 'Your approved card is signed with Ed25519. Keep name and college hidden until you reveal them to one employer.',
              to: '/verify',
            },
          ].map((step) => (
            <div
              key={step.num}
              className="py-10 md:px-8 md:first:pl-0 md:last:pr-0 md:border-r md:last:border-r-0 border-b md:border-b-0 border-black/12 flex flex-col justify-between gap-6"
            >
              <div className="space-y-3">
                <p className="font-mono text-[12px] text-[#ff4000]">{step.num}</p>
                <h2 className="font-display text-[28px] font-medium text-black">{step.title}</h2>
                <p className="text-[15px] leading-[1.5] text-[#555555]">{step.copy}</p>
              </div>
              <Link
                to={step.to}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-black hover:text-[#ff4000] transition-colors"
              >
                Open {step.title.toLowerCase()}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* ── COMPARISON MATRIX (matches humbleops.com Screenshot 2!) ── */}
      <section className="mx-auto max-w-[1200px] px-6 py-12 md:py-20">
        <div className="text-center max-w-[68ch] mx-auto space-y-6 mb-16">
          <h2 className="font-display text-[34px] md:text-[48px] font-medium tracking-[-0.035em] leading-[1.08] text-black">
            Why SkillProof Is Safer —
            <br />
            and Beats the Alternatives
          </h2>
          <p className="border-l border-r border-black/15 px-6 md:px-10 py-1 text-[14px] md:text-[15px] leading-[1.55] text-[#555555] mx-auto max-w-[58ch]">
            Self-reported résumés ask employers to trust typed claims with no audit trail.
            SkillProof links every claim to consenting session logs, checks for gaming, and states
            clearly what a signature does not prove.
          </p>
        </div>

        <div className="overflow-x-auto pt-4">
          <table className="w-full min-w-[740px] border-collapse text-left text-[13.5px]">
            <thead>
              <tr>
                <th className="p-5 w-[22%]" />
                <th className="p-6 bg-[#ff4000] text-white rounded-t-[20px] text-center w-[26%]">
                  <span
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full"
                    aria-label="SkillProof"
                  >
                    <span className="h-3.5 w-6 rounded-b-full border-b-[4.5px] border-white" />
                  </span>
                </th>
                <th className="p-5 font-display text-[17px] font-medium text-black text-center w-[18%]">
                  Self-Reported
                  <br />
                  Résumé
                </th>
                <th className="p-5 font-display text-[17px] font-medium text-black text-center w-[17%]">
                  Unverified
                  <br />
                  Portfolio
                </th>
                <th className="p-5 font-display text-[17px] font-medium text-black text-center w-[17%]">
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
                  'Links that anyone can copy',
                  'Degree & GPA proxy',
                ],
                [
                  'Tamper check',
                  'Real Ed25519 signature — edited card fails',
                  'Editable PDF anytime',
                  'No signature check',
                  'Slow manual emails',
                ],
                [
                  'Gaming checks',
                  'Flags scripts, padding & broken chains',
                  'None',
                  'None',
                  'Ignores work process',
                ],
                [
                  'Uncertain cases',
                  'Routed to human review with required note',
                  'Not checked',
                  'Not checked',
                  'Auto-filtered out',
                ],
                [
                  'Privacy control',
                  'Name & college hidden until you reveal',
                  'Everything exposed',
                  'Public identity',
                  'Biased by college first',
                ],
                [
                  'Stated limits',
                  'Explicitly notes what signing does not prove',
                  'Rarely disclosed',
                  'Rarely disclosed',
                  'Assumed proof of skill',
                ],
              ].map(([label, sp, res, port, col], idx, arr) => {
                const isLast = idx === arr.length - 1
                return (
                  <tr key={label} className="border-t border-black/10">
                    <td
                      className={`p-5 font-medium text-black border-l border-black/10 ${
                        isLast ? 'rounded-bl-[16px] border-b border-black/10' : ''
                      }`}
                    >
                      {label}
                    </td>
                    <td
                      className={`p-5 bg-[#ff4000] text-white font-medium border-t border-white/20 ${
                        isLast ? 'rounded-b-[16px]' : ''
                      }`}
                    >
                      {sp}
                    </td>
                    <td
                      className={`p-5 text-[#6e6e6e] border-r border-black/10 ${
                        isLast ? 'border-b border-black/10' : ''
                      }`}
                    >
                      {res}
                    </td>
                    <td
                      className={`p-5 text-[#6e6e6e] border-r border-black/10 ${
                        isLast ? 'border-b border-black/10' : ''
                      }`}
                    >
                      {port}
                    </td>
                    <td
                      className={`p-5 text-[#6e6e6e] border-r border-black/10 ${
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
      </section>

      {/* ── QUIET FEATURE ROW (using generated verification lens visual) ── */}
      <section className="mx-auto max-w-[1200px] px-6 py-20 md:py-24">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 items-center">
          <div className="md:col-span-6 space-y-4">
            <p className="hp-eyebrow">Honest Verification</p>
            <h2 className="font-display text-[32px] md:text-[42px] font-medium">
              Clear about what a seal proves — and does not.
            </h2>
            <p className="text-[15px] leading-[1.55] text-[#555555] max-w-[48ch]">
              A digital signature proves integrity and signer — never complete mastery or unaided
              authorship. Every card carries that notice in English and Hindi.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/results" className="hp-btn-primary">
                See demo results
              </Link>
              <Link to="/how-it-works" className="hp-btn-secondary">
                How it works
              </Link>
            </div>
          </div>

          <div className="md:col-span-6">
            <div className="hp-card overflow-hidden aspect-[4/3]">
              <img
                src="/assets/feature-verification.jpg"
                alt="Minimal frosted glass lens hovering above layered horizontal planes representing verification"
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── ATMOSPHERIC HORIZON BAND (smooth fade into black footer, matches Screenshot 1!) ── */}
      <section className="relative mt-8 w-full overflow-hidden">
        <div className="relative h-[220px] md:h-[300px] w-full">
          <img
            src="/assets/hero-visual.jpg"
            alt="Minimal architectural forms fading into the dark footer"
            loading="lazy"
            className="h-full w-full object-cover object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-b from-[#fafafa]/10 via-[#000000]/45 to-[#000000]"
            aria-hidden="true"
          />
        </div>
      </section>
    </main>
  )
}
