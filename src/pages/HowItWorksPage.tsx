import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { TrustBadge } from '../components/StatusPill'

export function HowItWorksPage() {
  return (
    <main className="mx-auto max-w-[1200px] px-6 pt-28 pb-16 animate-calm space-y-16">
      <div className="space-y-3 pb-8 border-b border-black/10">
        <p className="hp-eyebrow">How It Works · Architecture & Trust Model</p>
        <h1 className="font-display text-[36px] md:text-[52px] font-medium tracking-[-0.04em] leading-[1.08]">
          Trust built on clear rules<span className="text-[#ff4000]">.</span>
        </h1>
        <p className="text-[16px] text-[#555555] max-w-[62ch]">
          SkillProof avoids black-box decisions. Rules check the evidence first, humans handle
          borderline work, and cryptographic signing seals the final record.
        </p>
      </div>

      {/* Pipeline */}
      <section className="space-y-6">
        <p className="hp-eyebrow">End-to-end flow</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
          {[
            ['1', 'Consent', 'User selects exact sessions to share.'],
            ['2', 'Collect', 'Extract tasks, tests & sanitized hashes.'],
            ['3', 'Check', 'Rule checks flag scripts, padding & copies.'],
            ['4', 'Review', 'Uncertain cases go to a human queue.'],
            ['5', 'Sign', 'Approved record signed with Ed25519.'],
            ['6', 'Verify', 'Employer checks integrity in <60s.'],
          ].map(([num, title, desc]) => (
            <div key={num} className="hp-card p-6 space-y-2">
              <p className="font-mono text-[12px] text-[#ff4000]">{num}</p>
              <h2 className="font-display text-[20px] font-medium">{title}</h2>
              <p className="text-[13px] text-[#555555] leading-[1.45]">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Evidence Trust Levels */}
      <section className="space-y-6">
        <div className="space-y-2">
          <p className="hp-eyebrow">Evidence Trust Levels</p>
          <h2 className="font-display text-[30px] md:text-[38px] font-medium">
            Not all evidence carries equal weight.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="hp-card p-8 space-y-4">
            <TrustBadge level="High" />
            <h3 className="font-display text-[22px] font-medium">Reproducible output</h3>
            <p className="text-[14px] text-[#555555] leading-[1.55]">
              Artifacts backed by passing test runs or verifiable digests that a reviewer can rerun
              independently.
            </p>
          </div>

          <div className="hp-card p-8 space-y-4">
            <TrustBadge level="Medium" />
            <h3 className="font-display text-[22px] font-medium">Live-captured events</h3>
            <p className="text-[14px] text-[#555555] leading-[1.55]">
              Session events recorded by Rings and timestamped by a trusted server as they happen,
              preventing after-the-fact chain rebuilding.
            </p>
          </div>

          <div className="hp-card p-8 space-y-4">
            <TrustBadge level="Low" />
            <h3 className="font-display text-[22px] font-medium">Uploaded or self-reported</h3>
            <p className="text-[14px] text-[#555555] leading-[1.55]">
              User-uploaded logs or manual descriptions without independent server timestamps. A
              cheater can regenerate a local hash chain.
            </p>
          </div>
        </div>
      </section>

      {/* Anti-Gaming Checks */}
      <section id="checks" className="space-y-6">
        <div className="space-y-2">
          <p className="hp-eyebrow">Anti-Gaming Rules</p>
          <h2 className="font-display text-[30px] md:text-[38px] font-medium">
            What we check before signing.
          </h2>
        </div>

        <div className="hp-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-[14px]">
              <thead>
                <tr className="border-b border-black/10 bg-[#f0f0f0]/70">
                  <th className="p-5 font-medium text-black">Problem</th>
                  <th className="p-5 font-medium text-black">Signal Checked</th>
                  <th className="p-5 font-medium text-black">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                <tr>
                  <td className="p-5 font-medium text-black">Scripted activity</td>
                  <td className="p-5 text-[#555]">Gap variation &lt; 0.16, burst speed, zero failed tests</td>
                  <td className="p-5 text-[#9c2b00] font-medium">Flagged</td>
                </tr>
                <tr>
                  <td className="p-5 font-medium text-black">Padded session</td>
                  <td className="p-5 text-[#555]">90+ min logged with low commits/hour or &ge;35% idle events</td>
                  <td className="p-5 text-[#9c2b00] font-medium">Flagged</td>
                </tr>
                <tr>
                  <td className="p-5 font-medium text-black">Copied work</td>
                  <td className="p-5 text-[#555]">Similarity &ge; 80% vs. existing work</td>
                  <td className="p-5 text-[#9c2b00] font-medium">Flagged</td>
                </tr>
                <tr>
                  <td className="p-5 font-medium text-black">Large paste + later edits</td>
                  <td className="p-5 text-[#555]">Paste block followed by genuine debugging and passing tests</td>
                  <td className="p-5 text-[#333] font-medium">Human review</td>
                </tr>
                <tr>
                  <td className="p-5 font-medium text-black">Edited log</td>
                  <td className="p-5 text-[#555]">Broken previous-event hash chain</td>
                  <td className="p-5 text-[#9c2b00] font-medium">Flagged</td>
                </tr>
                <tr>
                  <td className="p-5 font-medium text-black">Unsupported claim</td>
                  <td className="p-5 text-[#555]">Marked complete with zero passing test or artifact</td>
                  <td className="p-5 text-[#9c2b00] font-medium">Flagged</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* What a signature proves vs does not prove */}
      <section id="limits" className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="hp-card p-8 space-y-4 border-[#60a8c0]/45">
          <p className="hp-eyebrow">What signing proves</p>
          <h3 className="font-display text-[26px] font-medium">Integrity & signer</h3>
          <ul className="space-y-2.5 text-[15px] text-[#333] list-disc pl-5">
            <li>The record was signed by the listed Ed25519 key.</li>
            <li>No field was changed, added, or removed after signing.</li>
            <li>Revealed name/college matches the signed salted commitment.</li>
          </ul>
        </div>

        <div className="hp-card p-8 space-y-4 bg-[#f0f0f0]">
          <p className="hp-eyebrow">What signing does not prove</p>
          <h3 className="font-display text-[26px] font-medium">Skill, authorship, or privacy after reveal</h3>
          <ul className="space-y-2.5 text-[15px] text-[#333] list-disc pl-5">
            <li>It does not prove the candidate did the work unaided.</li>
            <li>It does not guarantee mastery beyond the recorded sessions.</li>
            <li>Once an employer sees a revealed field, they can still forward it.</li>
            <li>This prototype uses synthetic sample data and client-side demo signing.</li>
          </ul>
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link to="/verify" className="hp-btn-primary">
          Try the live verifier
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
        <Link to="/results" className="hp-btn-secondary">
          See demo results
        </Link>
      </div>
    </main>
  )
}
