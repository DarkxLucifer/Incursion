import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Eye,
  EyeOff,
  RotateCcw,
  Edit3,
  Globe,
  ShieldCheck,
  Clock,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { verifyCardSignature, verifyDisclosure } from '../lib/crypto'
import type { PersonaType, SignedCard } from '../lib/types'
import { StatusPill, TrustBadge } from '../components/StatusPill'

const PERSONA_TABS: { key: PersonaType; label: string }[] = [
  { key: 'genuine', label: 'Genuine' },
  { key: 'padded', label: 'Padded' },
  { key: 'scripted', label: 'Scripted fake' },
  { key: 'borderline', label: 'Borderline' },
]

export function VerifyPage() {
  const { cards, keyReady, decisions } = useApp()
  const [searchParams, setSearchParams] = useSearchParams()

  const paramPersona = (searchParams.get('persona') as PersonaType) || 'genuine'
  const safePersona: PersonaType = PERSONA_TABS.some((t) => t.key === paramPersona)
    ? paramPersona
    : 'genuine'

  const employerParam = searchParams.get('employer')
  const revealNameParam = searchParams.get('reveal_name') === '1'
  const revealCollegeParam = searchParams.get('reveal_college') === '1'

  const [tampered, setTampered] = useState(false)
  const [tamperNote, setTamperNote] = useState('')
  const [lang, setLang] = useState<'en' | 'hi'>('en')
  const [verifyState, setVerifyState] = useState<{
    valid: boolean
    elapsedMs: number
    payloadHash: string
  } | null>(null)
  const [nameProofValid, setNameProofValid] = useState<boolean | null>(null)
  const [collegeProofValid, setCollegeProofValid] = useState<boolean | null>(null)

  const originalCard = cards ? cards[safePersona] : null

  const activeCard: SignedCard | null = useMemo(() => {
    if (!originalCard) return null
    if (!tampered) return originalCard
    // Deliberate in-memory mutation to demonstrate real Ed25519 failure
    return {
      ...originalCard,
      payload: {
        ...originalCard.payload,
        skills: [...originalCard.payload.skills, 'Senior Cloud Architect (added)'],
      },
    }
  }, [originalCard, tampered])

  // Reset tamper when switching persona
  useEffect(() => {
    setTampered(false)
    setTamperNote('')
  }, [safePersona])

  // Real Ed25519 signature verification
  useEffect(() => {
    let cancelled = false
    async function runCheck() {
      if (!activeCard) return
      const res = await verifyCardSignature(activeCard)
      if (!cancelled) {
        setVerifyState({
          valid: res.valid,
          elapsedMs: res.elapsedMs,
          payloadHash: res.payloadHash,
        })
      }
    }
    void runCheck()
    return () => {
      cancelled = true
    }
  }, [activeCard])

  // Verify salted disclosure commitments if employer reveal link is opened
  useEffect(() => {
    let cancelled = false
    async function checkDisclosures() {
      if (!originalCard) return
      if (revealNameParam) {
        const comm = originalCard.payload.hidden_commitments.find((c) => c.field === 'name')
        const ok = comm
          ? await verifyDisclosure(
              originalCard.private_secrets.name,
              originalCard.private_secrets.name_salt,
              comm.hash,
            )
          : false
        if (!cancelled) setNameProofValid(ok)
      } else {
        setNameProofValid(null)
      }

      if (revealCollegeParam) {
        const comm = originalCard.payload.hidden_commitments.find((c) => c.field === 'college')
        const ok = comm
          ? await verifyDisclosure(
              originalCard.private_secrets.college,
              originalCard.private_secrets.college_salt,
              comm.hash,
            )
          : false
        if (!cancelled) setCollegeProofValid(ok)
      } else {
        setCollegeProofValid(null)
      }
    }
    void checkDisclosures()
    return () => {
      cancelled = true
    }
  }, [originalCard, revealNameParam, revealCollegeParam])

  const handleTamper = () => {
    setTampered(true)
    setTamperNote('Added unverified skill "Senior Cloud Architect (added)" without re-signing.')
  }

  const handleRestore = () => {
    setTampered(false)
    setTamperNote('')
  }

  const handlePersonaSwitch = (p: PersonaType) => {
    const next = new URLSearchParams(searchParams)
    next.set('persona', p)
    next.delete('employer')
    next.delete('reveal_name')
    next.delete('reveal_college')
    next.delete('grant')
    setSearchParams(next)
  }

  const qrValue =
    typeof window !== 'undefined'
      ? `${window.location.origin}/verify?persona=${safePersona}`
      : `https://skillproof.local/verify?persona=${safePersona}`

  const flaggedCount =
    activeCard?.payload.claims.filter((c) => c.status === 'flagged').length ?? 0
  const reviewCount =
    activeCard?.payload.claims.filter((c) => c.status === 'needs_review').length ?? 0

  return (
    <main className="mx-auto max-w-[1200px] px-6 pt-28 pb-16 animate-calm">
      {/* Header row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-black/10">
        <div className="space-y-3">
          <p className="hp-eyebrow">Verification Page · Sample Data · Demo Signing</p>
          <h1 className="font-display text-[36px] md:text-[52px] font-medium tracking-[-0.04em] leading-[1.08]">
            Verify this card<span className="text-[#ff4000]">.</span>
          </h1>
          <p className="text-[16px] text-[#555555] max-w-[60ch]">
            Real Ed25519 signature check runs in your browser. Inspect the result, evidence level,
            and limits in under 60 seconds.
          </p>
        </div>

        {/* Persona Switcher */}
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="Choose sample persona card"
        >
          {PERSONA_TABS.map((tab) => {
            const active = safePersona === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handlePersonaSwitch(tab.key)}
                className={`min-h-[40px] rounded-full px-4 text-[13px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-black text-[#fafafa]'
                    : 'bg-transparent border border-black/15 text-[#444] hover:border-black/40 hover:text-black'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
      </div>

      {!keyReady || !activeCard || !verifyState ? (
        <div className="hp-card mt-8 p-12 text-center text-[#6e6e6e]">
          Generating demo Ed25519 keypair and signing sample cards…
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          {/* LARGE TOP RESULT BANNER */}
          <section
            aria-live="polite"
            className={`rounded-[30px] border p-8 md:p-10 transition-colors ${
              !verifyState.valid
                ? 'bg-[#ff4000]/8 border-[#ff4000]/45'
                : flaggedCount > 0
                  ? 'bg-[#f0f0f0] border-[#c0c0c0]'
                  : 'bg-[#fdfef8] border-[#60a8c0]/50'
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="flex items-start gap-4">
                {!verifyState.valid ? (
                  <XCircle className="h-11 w-11 text-[#ff4000] shrink-0 mt-1" aria-hidden="true" />
                ) : flaggedCount > 0 ? (
                  <AlertTriangle
                    className="h-11 w-11 text-[#ff4000] shrink-0 mt-1"
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2
                    className="h-11 w-11 text-[#174857] shrink-0 mt-1"
                    aria-hidden="true"
                  />
                )}
                <div className="space-y-1.5">
                  <p className="hp-eyebrow">
                    {!verifyState.valid
                      ? 'Ed25519 signature check failed'
                      : 'Ed25519 signature valid'}
                  </p>
                  <h2 className="font-display text-[36px] md:text-[52px] font-medium tracking-[-0.04em] leading-none">
                    {!verifyState.valid
                      ? 'Changed'
                      : flaggedCount > 0
                        ? 'Genuine signature · Flagged content'
                        : reviewCount > 0
                          ? 'Genuine signature · Needs review'
                          : 'Genuine'}
                  </h2>
                  <p className="text-[15px] text-[#444444] max-w-[60ch]">
                    {!verifyState.valid
                      ? 'This card was altered after signing. The cryptographic signature no longer matches the card data.'
                      : flaggedCount > 0
                        ? 'The card itself has not been edited, but anti-gaming rules flagged the underlying activity sessions.'
                        : reviewCount > 0
                          ? 'The card is untampered, but one or more borderline sessions are held for human review.'
                          : 'The signature matches the exact payload signed by the demo issuer. No fields were modified.'}
                  </p>
                  {tamperNote && (
                    <p className="text-[13px] font-medium text-[#9c2b00] pt-1">
                      Demo tamper applied: {tamperNote}
                    </p>
                  )}
                </div>
              </div>

              {/* Tamper Demo Actions */}
              <div className="flex flex-wrap gap-3 shrink-0">
                {!tampered ? (
                  <button
                    type="button"
                    onClick={handleTamper}
                    className="hp-btn-primary"
                  >
                    <Edit3 size={15} aria-hidden="true" />
                    Edit this card
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleRestore}
                    className="hp-btn-primary"
                  >
                    <RotateCcw size={15} aria-hidden="true" />
                    Restore original
                  </button>
                )}
                <Link to="/dashboard" className="hp-btn-secondary">
                  Control sharing
                </Link>
              </div>
            </div>

            {/* Key metadata strip */}
            <div className="mt-8 pt-6 border-t border-black/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-[13px]">
              <div>
                <p className="text-[#6e6e6e] uppercase tracking-[0.06em] text-[11px]">Signer</p>
                <p className="font-medium text-black mt-0.5">{activeCard.payload.signer_name}</p>
              </div>
              <div>
                <p className="text-[#6e6e6e] uppercase tracking-[0.06em] text-[11px]">Key ID</p>
                <p className="font-mono text-[12px] text-black mt-0.5">
                  {activeCard.payload.signer_key_id}
                </p>
              </div>
              <div>
                <p className="text-[#6e6e6e] uppercase tracking-[0.06em] text-[11px]">
                  Verification Time
                </p>
                <p className="font-medium text-black mt-0.5 flex items-center gap-1.5">
                  <Clock size={13} aria-hidden="true" />
                  {verifyState.elapsedMs} ms
                </p>
              </div>
              <div>
                <p className="text-[#6e6e6e] uppercase tracking-[0.06em] text-[11px]">
                  Evidence Trust Level
                </p>
                <div className="mt-1">
                  <TrustBadge level={activeCard.payload.evidence_level} />
                </div>
              </div>
            </div>
          </section>

          {/* Main 2-column content */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left column: Summary, Skills, Claims */}
            <div className="lg:col-span-8 space-y-8">
              {/* Plain-language Summary with EN / HI switch */}
              <section className="hp-card p-8">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                  <div className="flex items-center gap-2">
                    <Globe size={16} className="text-[#6e6e6e]" aria-hidden="true" />
                    <p className="hp-eyebrow">Plain-Language Summary</p>
                  </div>
                  <div className="inline-flex rounded-full border border-black/15 p-0.5">
                    <button
                      type="button"
                      onClick={() => setLang('en')}
                      className={`min-h-[34px] rounded-full px-3.5 text-[12px] font-medium cursor-pointer transition-colors ${
                        lang === 'en' ? 'bg-black text-white' : 'text-[#555] hover:text-black'
                      }`}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => setLang('hi')}
                      className={`min-h-[34px] rounded-full px-3.5 text-[12px] font-medium cursor-pointer transition-colors ${
                        lang === 'hi' ? 'bg-black text-white' : 'text-[#555] hover:text-black'
                      }`}
                    >
                      हिन्दी
                    </button>
                  </div>
                </div>

                <p className="text-[16px] leading-[1.6] text-[#171717]">
                  {lang === 'en' ? activeCard.payload.summary_en : activeCard.payload.summary_hi}
                </p>

                <div className="mt-6 pt-5 border-t border-black/10">
                  <p className="text-[12px] uppercase tracking-[0.06em] text-[#6e6e6e] font-medium mb-2">
                    {lang === 'en' ? 'Limitations' : 'सीमाएँ'}
                  </p>
                  <p className="text-[13px] leading-[1.55] text-[#555555]">
                    {lang === 'en'
                      ? activeCard.payload.limitations_en
                      : activeCard.payload.limitations_hi}
                  </p>
                </div>
              </section>

              {/* Demonstrated Skills */}
              <section className="hp-card p-8">
                <p className="hp-eyebrow mb-4">Demonstrated Skill Tags</p>
                <div className="flex flex-wrap gap-2.5">
                  {activeCard.payload.skills.map((skill) => {
                    const isAddedTamper = skill.includes('(added)')
                    return (
                      <span
                        key={skill}
                        className={`rounded-full px-4 py-2 text-[13px] font-medium border ${
                          isAddedTamper
                            ? 'border-[#ff4000] bg-[#ff4000]/10 text-[#9c2b00]'
                            : 'border-black/12 bg-[#f0f0f0] text-black'
                        }`}
                      >
                        {skill}
                      </span>
                    )
                  })}
                </div>
              </section>

              {/* Linked Claims & Evidence */}
              <section className="hp-card p-8">
                <div className="flex items-center justify-between mb-6">
                  <p className="hp-eyebrow">Session-Linked Claims ({activeCard.payload.claims.length})</p>
                  <span className="text-[12px] text-[#6e6e6e]">Sample data</span>
                </div>

                <div className="divide-y divide-black/10">
                  {activeCard.payload.claims.map((claim) => {
                    const sid = claim.evidence_session_ids[0]
                    const humanDecision = sid ? decisions[sid] : undefined
                    return (
                      <div key={claim.claim_id} className="py-5 first:pt-0 last:pb-0 space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-[15px] font-medium text-black">{claim.statement}</p>
                            <p className="text-[13px] text-[#6e6e6e] mt-0.5">
                              {claim.skill} · Evidence ID: {claim.evidence_session_ids.join(', ')}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <TrustBadge level={claim.trust_level} />
                            <StatusPill status={claim.status} />
                          </div>
                        </div>
                        <p className="text-[13px] text-[#555555]">{claim.reason}</p>
                        {humanDecision && (
                          <p className="text-[12px] font-medium text-[#174857] bg-[#60a8c0]/10 border border-[#60a8c0]/35 rounded-xl px-3 py-2 inline-block">
                            Human reviewer {humanDecision.decision}: “{humanDecision.note}”
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>
            </div>

            {/* Right column: Selective disclosure, QR, Proves / Does not prove */}
            <div className="lg:col-span-4 space-y-8">
              {/* Selective Disclosure */}
              <section className="hp-card p-8 space-y-5">
                <div className="flex items-center justify-between">
                  <p className="hp-eyebrow">Identity Disclosure</p>
                  {employerParam && (
                    <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-black text-white">
                      Scoped: {employerParam}
                    </span>
                  )}
                </div>

                <div className="space-y-4">
                  <div className="rounded-2xl border border-black/10 bg-[#fafafa] p-4">
                    <div className="flex items-center justify-between text-[12px] text-[#6e6e6e] mb-1">
                      <span>Name</span>
                      {revealNameParam ? (
                        <span className="inline-flex items-center gap-1 text-[#174857] font-medium">
                          <Eye size={13} aria-hidden="true" /> Disclosed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <EyeOff size={13} aria-hidden="true" /> Hidden
                        </span>
                      )}
                    </div>
                    {revealNameParam ? (
                      <div className="space-y-1">
                        <p className="font-medium text-black">
                          {activeCard.private_secrets.name}
                        </p>
                        <p className="text-[11px] text-[#174857]">
                          {nameProofValid
                            ? 'Commitment hash matches signed card.'
                            : 'Disclosure mismatch.'}
                        </p>
                      </div>
                    ) : (
                      <p className="font-mono text-[11px] text-[#6e6e6e] truncate">
                        sha256:
                        {activeCard.payload.hidden_commitments
                          .find((c) => c.field === 'name')
                          ?.hash.slice(0, 22)}
                        …
                      </p>
                    )}
                  </div>

                  <div className="rounded-2xl border border-black/10 bg-[#fafafa] p-4">
                    <div className="flex items-center justify-between text-[12px] text-[#6e6e6e] mb-1">
                      <span>College</span>
                      {revealCollegeParam ? (
                        <span className="inline-flex items-center gap-1 text-[#174857] font-medium">
                          <Eye size={13} aria-hidden="true" /> Disclosed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <EyeOff size={13} aria-hidden="true" /> Hidden
                        </span>
                      )}
                    </div>
                    {revealCollegeParam ? (
                      <div className="space-y-1">
                        <p className="font-medium text-black">
                          {activeCard.private_secrets.college}
                        </p>
                        <p className="text-[11px] text-[#174857]">
                          {collegeProofValid
                            ? 'Commitment hash matches signed card.'
                            : 'Disclosure mismatch.'}
                        </p>
                      </div>
                    ) : (
                      <p className="font-mono text-[11px] text-[#6e6e6e] truncate">
                        sha256:
                        {activeCard.payload.hidden_commitments
                          .find((c) => c.field === 'college')
                          ?.hash.slice(0, 22)}
                        …
                      </p>
                    )}
                  </div>
                </div>

                <p className="text-[12px] text-[#6e6e6e] leading-[1.5]">
                  Name and college stay out of the shared payload by default. Generate a
                  single-employer link in{' '}
                  <Link to="/dashboard" className="underline text-black hover:text-[#ff4000]">
                    My Dashboard
                  </Link>
                  .
                </p>
              </section>

              {/* QR Code */}
              <section className="hp-card p-8 flex flex-col items-center text-center gap-4">
                <p className="hp-eyebrow">Scan to verify</p>
                <div className="rounded-2xl bg-white p-4 border border-black/10">
                  <QRCodeSVG value={qrValue} size={148} fgColor="#000000" bgColor="#ffffff" />
                </div>
                <p className="font-mono text-[11px] text-[#6e6e6e] break-all">
                  {activeCard.payload.card_id}
                </p>
              </section>

              {/* What Signing Proves / Does Not Prove */}
              <section className="hp-card p-8 space-y-5">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={16} className="text-black" aria-hidden="true" />
                  <p className="hp-eyebrow">What signing proves</p>
                </div>

                <div className="space-y-3 text-[13px] leading-[1.5]">
                  <div className="rounded-2xl bg-[#60a8c0]/10 border border-[#60a8c0]/30 p-4">
                    <p className="font-medium text-black mb-1">Proves</p>
                    <p className="text-[#333]">
                      The card came from the listed signer and has not changed since signing.
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#f0f0f0] border border-black/10 p-4">
                    <p className="font-medium text-black mb-1">Does not prove</p>
                    <p className="text-[#444]">
                      That this person did the work unaided, has full mastery of the skill, or that
                      an employer won’t forward revealed fields.
                    </p>
                  </div>
                </div>
              </section>

              {/* Digest */}
              <section className="hp-card p-6 space-y-2">
                <p className="hp-eyebrow">Payload SHA-256 Digest</p>
                <p className="font-mono text-[11px] text-[#555] break-all">
                  {verifyState.payloadHash}
                </p>
                <p className="text-[11px] text-[#6e6e6e] pt-1">
                  Hash chain head: <span className="font-mono">{activeCard.payload.hash_chain_head}</span>
                </p>
              </section>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
