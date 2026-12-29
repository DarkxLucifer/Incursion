import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Eye, EyeOff, Link2, Lock, ArrowRight } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { StatusPill, TrustBadge } from '../components/StatusPill'

export function DashboardPage() {
  const {
    sessions,
    validations,
    consentGiven,
    setConsentGiven,
    selectedSessionIds,
    toggleSessionId,
    revealNameDefault,
    setRevealNameDefault,
    revealCollegeDefault,
    setRevealCollegeDefault,
    shareGrants,
    createShareGrant,
    cards,
  } = useApp()

  const [employerName, setEmployerName] = useState('')
  const [latestCreatedUrl, setLatestCreatedUrl] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const genuineCard = cards?.genuine
  const disclosedCount =
    4 + (revealNameDefault ? 1 : 0) + (revealCollegeDefault ? 1 : 0)

  const handleGenerateShare = (e: React.FormEvent) => {
    e.preventDefault()
    if (!consentGiven) return
    const grant = createShareGrant(employerName, revealNameDefault, revealCollegeDefault)
    setLatestCreatedUrl(grant.url)
    setEmployerName('')
  }

  const handleCopy = (id: string, path: string) => {
    const full = `${window.location.origin}${path}`
    void navigator.clipboard?.writeText(full)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 1600)
  }

  return (
    <main className="mx-auto max-w-[1200px] px-6 pt-28 pb-16 animate-calm">
      <div className="space-y-3 pb-8 border-b border-black/10">
        <p className="hp-eyebrow">My Dashboard · Consent & Selective Disclosure</p>
        <h1 className="font-display text-[36px] md:text-[52px] font-medium tracking-[-0.04em] leading-[1.08]">
          Control what you share<span className="text-[#ff4000]">.</span>
        </h1>
        <p className="text-[16px] text-[#555555] max-w-[62ch]">
          SkillProof only reads sessions you approve. Name and college stay hidden and out of the
          shared data until you choose to reveal them to one employer.
        </p>
      </div>

      {/* Step 1: Consent Gate */}
      <section className="hp-card mt-8 p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-[64ch]">
            <p className="hp-eyebrow">Step 1 · Session Consent</p>
            <h2 className="font-display text-[24px] font-medium">
              Allow SkillProof to read selected sample sessions
            </h2>
            <p className="text-[14px] text-[#555555]">
              Only task outcomes, edit timing, and sanitized artifact hashes are collected. File
              usernames and local paths are stripped before signing.
            </p>
          </div>

          <label className="inline-flex items-start gap-3 rounded-2xl border border-black/15 bg-[#fafafa] px-5 py-4 cursor-pointer shrink-0 select-none">
            <input
              type="checkbox"
              checked={consentGiven}
              onChange={(e) => setConsentGiven(e.target.checked)}
              className="mt-0.5 h-5 w-5 accent-black cursor-pointer"
            />
            <span className="text-[14px] font-medium text-black">
              I consent to reading my selected sessions
            </span>
          </label>
        </div>
      </section>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Step 2: Session Selection */}
        <section className="lg:col-span-7 hp-card p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div>
              <p className="hp-eyebrow">Step 2 · Choose Sessions ({selectedSessionIds.length} selected)</p>
              <h2 className="font-display text-[24px] font-medium mt-1">
                Claims & validation status
              </h2>
            </div>
            <span className="text-[12px] text-[#6e6e6e]">Sample data</span>
          </div>

          {!consentGiven && (
            <div className="mb-6 rounded-2xl border border-black/12 bg-[#f0f0f0] px-4 py-3 text-[13px] text-[#444]">
              Check the consent box above to enable session selection and share-link creation.
            </div>
          )}

          <div className="divide-y divide-black/10">
            {sessions.slice(0, 10).map((session) => {
              const v = validations[session.session_id]
              const checked = selectedSessionIds.includes(session.session_id)
              return (
                <label
                  key={session.session_id}
                  className={`flex items-start gap-4 py-4 first:pt-0 last:pb-0 ${
                    consentGiven ? 'cursor-pointer' : 'opacity-55 cursor-not-allowed'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!consentGiven}
                    checked={checked}
                    onChange={() => toggleSessionId(session.session_id)}
                    className="mt-1 h-4 w-4 accent-black shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[15px] font-medium text-black">{session.title}</p>
                      <div className="flex items-center gap-2">
                        <TrustBadge level={session.trust_level} />
                        {v && <StatusPill status={v.status} />}
                      </div>
                    </div>
                    <p className="text-[13px] text-[#6e6e6e]">
                      {session.session_id} · {session.skill_tag} · {session.duration_minutes}m ·{' '}
                      {session.output_commits} commits · {session.tests_passed} passed
                    </p>
                    {v && v.flags.length > 0 && (
                      <p className="text-[12px] text-[#9c2b00]">{v.flags[0].detail}</p>
                    )}
                  </div>
                </label>
              )
            })}
          </div>
        </section>

        {/* Step 3: Privacy & One-Employer Share Link */}
        <div className="lg:col-span-5 space-y-8">
          <section className="hp-card p-8 space-y-6">
            <div>
              <p className="hp-eyebrow">Step 3 · Privacy Controls</p>
              <h2 className="font-display text-[24px] font-medium mt-1">
                Hide or reveal identity
              </h2>
              <p className="text-[13px] text-[#555555] mt-1">
                Both fields are hidden by default. Currently sharing{' '}
                <strong className="text-black">{disclosedCount} of 6</strong> fields.
              </p>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setRevealNameDefault(!revealNameDefault)}
                className="w-full flex items-center justify-between rounded-2xl border border-black/12 bg-[#fafafa] px-4 py-3.5 text-left hover:border-black/30 transition-colors cursor-pointer"
                aria-pressed={revealNameDefault}
              >
                <div>
                  <p className="text-[14px] font-medium text-black">Name</p>
                  <p className="text-[12px] text-[#6e6e6e]">
                    {revealNameDefault
                      ? genuineCard?.private_secrets.name ?? 'Priya Nair'
                      : 'Hidden (salted SHA-256 only)'}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium">
                  {revealNameDefault ? (
                    <>
                      <Eye size={14} className="text-[#174857]" aria-hidden="true" />
                      Shown
                    </>
                  ) : (
                    <>
                      <EyeOff size={14} className="text-[#6e6e6e]" aria-hidden="true" />
                      Hidden
                    </>
                  )}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setRevealCollegeDefault(!revealCollegeDefault)}
                className="w-full flex items-center justify-between rounded-2xl border border-black/12 bg-[#fafafa] px-4 py-3.5 text-left hover:border-black/30 transition-colors cursor-pointer"
                aria-pressed={revealCollegeDefault}
              >
                <div>
                  <p className="text-[14px] font-medium text-black">College</p>
                  <p className="text-[12px] text-[#6e6e6e]">
                    {revealCollegeDefault
                      ? genuineCard?.private_secrets.college ?? 'Govt. Engineering College'
                      : 'Hidden (salted SHA-256 only)'}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium">
                  {revealCollegeDefault ? (
                    <>
                      <Eye size={14} className="text-[#174857]" aria-hidden="true" />
                      Shown
                    </>
                  ) : (
                    <>
                      <EyeOff size={14} className="text-[#6e6e6e]" aria-hidden="true" />
                      Hidden
                    </>
                  )}
                </span>
              </button>
            </div>

            <form onSubmit={handleGenerateShare} className="pt-4 border-t border-black/10 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="employer-name"
                  className="text-[12px] uppercase tracking-[0.06em] text-[#6e6e6e] font-medium block"
                >
                  Employer name (single recipient)
                </label>
                <input
                  id="employer-name"
                  type="text"
                  value={employerName}
                  onChange={(e) => setEmployerName(e.target.value)}
                  placeholder="e.g. Acme Engineering"
                  className="w-full min-h-[44px] rounded-full border border-black/20 bg-white px-4 text-[14px] text-black placeholder:text-[#909090]"
                />
              </div>

              <button
                type="submit"
                disabled={!consentGiven}
                className="hp-btn-primary w-full"
              >
                <Lock size={14} aria-hidden="true" />
                Create one-employer share link
              </button>
            </form>

            {latestCreatedUrl && (
              <div className="rounded-2xl border border-[#60a8c0]/45 bg-[#60a8c0]/10 p-4 space-y-2">
                <p className="text-[12px] font-medium text-[#174857]">Share link ready</p>
                <Link
                  to={latestCreatedUrl}
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-black underline"
                >
                  Open scoped verification page
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
            )}
          </section>

          {/* Created Grants List */}
          <section className="hp-card p-8 space-y-4">
            <p className="hp-eyebrow">Active Employer Links ({shareGrants.length})</p>
            {shareGrants.length === 0 ? (
              <p className="text-[13px] text-[#6e6e6e]">
                No employer links generated yet. Links you create will show exactly which fields
                were disclosed.
              </p>
            ) : (
              <ul className="space-y-3">
                {shareGrants.map((grant) => (
                  <li
                    key={grant.grant_id}
                    className="rounded-2xl border border-black/10 bg-[#fafafa] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[14px] font-medium text-black">{grant.employer_name}</p>
                      <button
                        type="button"
                        onClick={() => handleCopy(grant.grant_id, grant.url)}
                        className="inline-flex items-center gap-1 text-[12px] text-[#444] hover:text-black cursor-pointer"
                      >
                        {copiedId === grant.grant_id ? (
                          <>
                            <Check size={13} aria-hidden="true" /> Copied
                          </>
                        ) : (
                          <>
                            <Link2 size={13} aria-hidden="true" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-[12px] text-[#6e6e6e]">
                      Name: {grant.reveal_name ? 'Shown' : 'Hidden'} · College:{' '}
                      {grant.reveal_college ? 'Shown' : 'Hidden'}
                    </p>
                    <Link
                      to={grant.url}
                      className="text-[12px] font-medium text-black underline inline-block"
                    >
                      Open as {grant.employer_name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </main>
  )
}
