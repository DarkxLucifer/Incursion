import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import {
  AlertTriangle,
  Clock,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileJson,
  Globe,
  Loader2,
  QrCode,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import { playError, playSuccess } from '../../lib/sound'

interface SharedFieldValue {
  value: string | null
  commitment_match: boolean
}

interface EvidenceEntry {
  title: string
  status: string
  source: string
  url?: string | null
  note?: string
}

interface VerifyResponse {
  source: 'database' | 'json_upload'
  valid: boolean
  status: 'Genuine' | 'Changed'
  card_id: string
  signer_name: string
  signer_key_id: string
  trusted_issuer_match: boolean
  issued_at: string | null
  elapsed_ms: number
  payload_sha256: string
  signature_hex: string
  verdict: string
  is_simulated: boolean
  payload: {
    card_id: string
    skills?: string[]
    claims?: Array<{ statement?: string; skill?: string; status?: string }>
    evidence?: EvidenceEntry[]
    summary_en?: string
    summary_hi?: string
    hidden_commitments?: Record<string, string>
  }
  shared_fields: Record<string, SharedFieldValue>
  hidden_fields: string[]
  employer_name: string | null
  limits_en: string
  limits_hi: string
  error: string | null
}

interface StoredCardSummary {
  card_id: string
  signer_key_id: string
  verdict: string
  is_simulated: boolean
  issued_at: string
}

export function VerifyTab({ onGoDashboard }: { onGoDashboard: () => void }) {
  const [searchParams] = useSearchParams()
  const initialCardId = searchParams.get('card_id') || ''
  const initialToken = searchParams.get('token') || ''

  const [inputMode, setInputMode] = useState<'id' | 'qr' | 'json'>('id')
  const [cardIdInput, setCardIdInput] = useState(initialCardId)
  const [tokenInput, setTokenInput] = useState(initialToken)
  const [qrInput, setQrInput] = useState(
    initialCardId ? `${window.location.origin}/verify?card_id=${initialCardId}${initialToken ? `&token=${initialToken}` : ''}` : '',
  )

  const [storedCards, setStoredCards] = useState<StoredCardSummary[]>([])
  const [loadingList, setLoadingList] = useState(true)
  const [apiOffline, setApiOffline] = useState(false)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<VerifyResponse | null>(null)
  const [originalExport, setOriginalExport] = useState<Record<string, unknown> | null>(null)
  const [shaking, setShaking] = useState(false)
  const [lang, setLang] = useState<'en' | 'hi'>('en')
  const fileRef = useRef<HTMLInputElement | null>(null)

  // Fetch real card IDs from FastAPI SQLite backend
  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await fetch('/api/cards')
        if (!res.ok) throw new Error('HTTP error')
        const data = (await res.json()) as { cards: StoredCardSummary[] }
        if (!cancelled) {
          setStoredCards(data.cards)
          setApiOffline(false)
          if (!initialCardId && data.cards.length > 0) {
            setCardIdInput(data.cards[0].card_id)
            void verifyByRequest({ card_id: data.cards[0].card_id })
          } else if (initialCardId) {
            void verifyByRequest({
              card_id: initialCardId,
              share_token: initialToken || undefined,
            })
          }
        }
      } catch {
        if (!cancelled) setApiOffline(true)
      } finally {
        if (!cancelled) setLoadingList(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const verifyByRequest = async (body: Record<string, unknown>, keepOriginal = false) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/verify-card', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data?.detail || `Verification failed (HTTP ${res.status}).`)
        setResult(null)
        return
      }
      const typed = data as VerifyResponse
      setResult(typed)
      setApiOffline(false)
      if (!keepOriginal) {
        setOriginalExport({
          card_id: typed.card_id,
          payload: typed.payload,
          signature_hex: typed.signature_hex,
        })
      }
      if (!typed.valid) {
        setShaking(true)
        playError()
        setTimeout(() => setShaking(false), 480)
      }
    } catch {
      setApiOffline(true)
      setError('Cannot reach the FastAPI verification backend at /api. Start uvicorn first.')
      setResult(null)
    } finally {
      setLoading(false)
    }
  }

  const handleTamperTest = async () => {
    if (!result) return
    const baseBundle = originalExport ?? {
      card_id: result.card_id,
      payload: result.payload,
      signature_hex: result.signature_hex,
    }
    const basePayload = (baseBundle.payload ?? result.payload) as Record<string, unknown>
    const skills = Array.isArray(basePayload.skills) ? [...(basePayload.skills as string[])] : []
    skills.push('Senior Architect (unsigned edit)')
    const modifiedBundle = {
      ...baseBundle,
      payload: {
        ...basePayload,
        skills,
      },
    }
    await verifyByRequest({ card_bundle: modifiedBundle }, true)
  }

  const handleRestore = async () => {
    if (!originalExport) return
    await verifyByRequest({ card_bundle: originalExport }, true)
    playSuccess()
  }

  const handleDownloadJson = async () => {
    if (!result) return
    try {
      const res = await fetch(`/api/cards/${encodeURIComponent(result.card_id)}/export`)
      if (!res.ok) {
        // fallback to current bundle
        const blob = new Blob([JSON.stringify(originalExport, null, 2)], {
          type: 'application/json',
        })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${result.card_id}.json`
        a.click()
        URL.revokeObjectURL(url)
        return
      }
      const data = await res.json()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${result.card_id}.json`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      setError('Could not export card JSON from server.')
    }
  }

  const handleJsonUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as Record<string, unknown>
      await verifyByRequest({ card_bundle: parsed })
    } catch {
      setError('Invalid JSON file. Upload an exported SkillProof card JSON.')
    } finally {
      e.target.value = ''
    }
  }

  const isInvalid = result !== null && !result.valid
  const qrValue = result
    ? `${window.location.origin}/verify?card_id=${result.card_id}${tokenInput ? `&token=${tokenInput}` : ''}`
    : `${window.location.origin}/verify`

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6e6e6e]">
            Server Verification · PyNaCl Ed25519 · SQLite
          </p>
          <h1 className="font-display text-[30px] md:text-[38px] font-medium tracking-[-0.035em] text-[#111111] mt-1">
            Check a card<span className="text-[#ff4800]">.</span>
          </h1>
          <p className="text-[14px] text-[#555] max-w-[62ch] mt-1">
            Verify by Card ID, QR link, or uploaded JSON file. Every signature check runs on the
            FastAPI server against the issuer&apos;s trusted Ed25519 public key.
          </p>
        </div>
      </div>

      {/* Offline warning (never fakes data!) */}
      {apiOffline && (
        <div
          role="alert"
          className="rounded-2xl border border-[#d92d20]/40 bg-[#fff3f1] px-5 py-4 flex items-start gap-2.5 text-[13.5px] text-[#b42318]"
        >
          <AlertTriangle size={17} className="shrink-0 mt-0.5" />
          <div>
            <strong>Backend not reachable.</strong> Start the FastAPI server from{' '}
            <code className="font-mono text-[12px]">backend/</code> using{' '}
            <code className="font-mono text-[12px]">uv run uvicorn main:app --port 8000</code>. No
            fake fallback results are shown.
          </div>
        </div>
      )}

      {/* 3-Mode Verification Input Card */}
      <section className="rounded-[24px] border border-black/12 bg-white p-6 space-y-5">
        <div className="inline-flex flex-wrap gap-1 rounded-full border border-black/12 bg-[#fafafa] p-1">
          {[
            { key: 'id', label: 'Card ID', icon: Search },
            { key: 'qr', label: 'QR / Share Link', icon: QrCode },
            { key: 'json', label: 'Upload JSON', icon: FileJson },
          ].map((m) => {
            const Icon = m.icon
            const active = inputMode === m.key
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setInputMode(m.key as 'id' | 'qr' | 'json')}
                className={`inline-flex items-center gap-1.5 min-h-[34px] rounded-full px-3.5 text-[12px] font-medium cursor-pointer transition-colors ${
                  active ? 'bg-[#111111] text-white' : 'text-[#555] hover:text-[#111111]'
                }`}
              >
                <Icon size={13} />
                {m.label}
              </button>
            )
          })}
        </div>

        {inputMode === 'id' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void verifyByRequest({
                card_id: cardIdInput.trim(),
                share_token: tokenInput.trim() || undefined,
              })
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <input
                type="text"
                value={cardIdInput}
                onChange={(e) => setCardIdInput(e.target.value)}
                placeholder="Card ID (e.g. SP-12AB34CD)"
                className="md:col-span-5 min-h-[44px] rounded-full border border-black/18 bg-[#fafafa] px-4 font-mono text-[13px] text-[#111111]"
              />
              <input
                type="text"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Optional employer share token"
                className="md:col-span-4 min-h-[44px] rounded-full border border-black/15 bg-[#fafafa] px-4 font-mono text-[12.5px] text-[#111111]"
              />
              <button type="submit" disabled={loading || !cardIdInput.trim()} className="md:col-span-3 sp-pill-primary">
                {loading && <Loader2 size={14} className="animate-spin" />}
                Verify card
              </button>
            </div>

            {!loadingList && storedCards.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#666]">
                <span>Stored DB cards:</span>
                {storedCards.map((c) => (
                  <button
                    key={c.card_id}
                    type="button"
                    onClick={() => {
                      setCardIdInput(c.card_id)
                      setTokenInput('')
                      void verifyByRequest({ card_id: c.card_id })
                    }}
                    className="rounded-full border border-black/12 bg-[#fafafa] px-3 py-1 font-mono text-[11px] text-[#111111] hover:border-[#ff4800] cursor-pointer"
                  >
                    {c.card_id}
                    {c.is_simulated ? ' (Simulated)' : ''}
                  </button>
                ))}
              </div>
            )}
          </form>
        )}

        {inputMode === 'qr' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void verifyByRequest({ qr_input: qrInput.trim() })
            }}
            className="grid grid-cols-1 md:grid-cols-12 gap-3"
          >
            <input
              type="text"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="Paste QR URL (e.g. http://localhost:5175/verify?card_id=...&token=...)"
              className="md:col-span-9 min-h-[44px] rounded-full border border-black/18 bg-[#fafafa] px-4 font-mono text-[12.5px] text-[#111111]"
            />
            <button type="submit" disabled={loading || !qrInput.trim()} className="md:col-span-3 sp-pill-primary">
              {loading && <Loader2 size={14} className="animate-spin" />}
              Verify link
            </button>
          </form>
        )}

        {inputMode === 'json' && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-dashed border-black/20 bg-[#fafafa] p-5">
            <div className="space-y-1">
              <p className="text-[13.5px] font-medium text-[#111111]">
                Upload a signed SkillProof JSON bundle
              </p>
              <p className="text-[12px] text-[#666]">
                Verified on the backend strictly against the issuer&apos;s public key. Changing a
                single byte fails verification.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                onChange={handleJsonUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="sp-pill-primary"
              >
                <Upload size={14} /> Choose JSON file
              </button>
            </div>
          </div>
        )}
      </section>

      {error && !apiOffline && (
        <div
          role="alert"
          className="rounded-2xl border border-[#d92d20]/40 bg-[#fff3f1] px-5 py-3.5 text-[13.5px] text-[#b42318]"
        >
          {error}
        </div>
      )}

      {/* LIVE VERIFICATION RESULT */}
      {result && (
        <div className="space-y-6">
          <section
            aria-live="polite"
            className={`rounded-[26px] border p-6 md:p-8 transition-colors ${
              shaking ? 'sp-shake' : ''
            } ${
              isInvalid
                ? 'bg-[#fff3f1] border-[#d92d20]/50'
                : 'bg-white border-[#15803d]/40'
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="flex items-start gap-4">
                <svg width="52" height="52" viewBox="0 0 48 48" fill="none" className="shrink-0 mt-0.5">
                  <g
                    className="transition-transform duration-300"
                    style={{
                      transform: isInvalid ? 'translate(-4px, 1.5px) rotate(-11deg)' : 'none',
                      transformOrigin: '24px 24px',
                    }}
                  >
                    <path
                      d="M24 4A20 20 0 0 0 24 44L21 31L26 24L20 16L24 4Z"
                      fill={isInvalid ? '#d92d20' : '#15803d'}
                    />
                  </g>
                  <g
                    className="transition-transform duration-300"
                    style={{
                      transform: isInvalid ? 'translate(4px, 1.5px) rotate(11deg)' : 'none',
                      transformOrigin: '24px 24px',
                    }}
                  >
                    <path
                      d="M24 4A20 20 0 0 1 24 44L21 31L26 24L20 16L24 4Z"
                      fill={isInvalid ? '#b42318' : '#166534'}
                    />
                  </g>
                  {!isInvalid && (
                    <path
                      d="M16.5 24.5L21.5 29.5L31.5 19"
                      stroke="#ffffff"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                </svg>

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#6e6e6e]">
                      {isInvalid
                        ? 'PyNaCl Ed25519 signature check failed'
                        : 'PyNaCl Ed25519 signature valid'}
                    </p>
                    {result.is_simulated && (
                      <span className="rounded-full bg-[#fff8ec] border border-[#d97706]/40 px-2 py-0.5 font-mono text-[10px] font-medium text-[#92400e]">
                        Simulated
                      </span>
                    )}
                  </div>
                  <h2
                    className={`font-display text-[34px] md:text-[42px] font-medium tracking-[-0.035em] leading-none ${
                      isInvalid ? 'text-[#b42318]' : 'text-[#166534]'
                    }`}
                  >
                    {result.status}
                  </h2>
                  <p className="text-[14px] text-[#444] max-w-[60ch] pt-1">
                    {isInvalid
                      ? result.error || 'The record was modified after signing and failed server verification.'
                      : `Verified against the server's trusted Ed25519 public key (${result.source === 'json_upload' ? 'uploaded JSON' : 'SQLite DB'}).`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="inline-flex items-center gap-1.5 min-h-[40px] rounded-full border border-black/15 bg-white px-4 text-[12px] font-medium text-[#111111] hover:bg-black/5 cursor-pointer"
                >
                  <Download size={13} /> Export JSON
                </button>
                {!isInvalid ? (
                  <button
                    type="button"
                    onClick={handleTamperTest}
                    className="sp-pill-primary min-h-[40px] px-5 text-[12px]"
                  >
                    <Edit3 size={13} /> Edit &amp; re-verify
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleRestore}
                    className="sp-pill-primary min-h-[40px] px-5 text-[12px]"
                  >
                    <RotateCcw size={13} /> Restore original
                  </button>
                )}
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-black/10 grid grid-cols-2 lg:grid-cols-4 gap-4 text-[12.5px]">
              <div>
                <p className="font-mono text-[10.5px] uppercase text-[#6e6e6e]">Signer</p>
                <p className="font-medium text-[#111111] mt-0.5 truncate">{result.signer_name}</p>
              </div>
              <div>
                <p className="font-mono text-[10.5px] uppercase text-[#6e6e6e]">Key ID</p>
                <p className="font-mono text-[11.5px] text-[#111111] mt-0.5 truncate">
                  {result.signer_key_id}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10.5px] uppercase text-[#6e6e6e]">Issued date</p>
                <p className="font-medium text-[#111111] mt-0.5">
                  {result.issued_at ? new Date(result.issued_at).toLocaleDateString() : '—'}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10.5px] uppercase text-[#6e6e6e]">Server check</p>
                <p className="font-medium text-[#111111] mt-0.5 inline-flex items-center gap-1">
                  <Clock size={12} /> {result.elapsed_ms} ms
                </p>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-8 space-y-6">
              {/* Skills */}
              <section className="rounded-[24px] border border-black/10 bg-white p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#6e6e6e]">
                    Skills &amp; verdict
                  </p>
                  <span className="rounded-full bg-[#f4f4f1] border border-black/10 px-3 py-0.5 text-[11.5px] font-medium text-[#111111]">
                    {result.verdict}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(result.payload.skills ?? []).map((skill) => {
                    const edited = skill.includes('(unsigned edit)')
                    return (
                      <span
                        key={skill}
                        className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-medium border ${
                          edited
                            ? 'border-[#d92d20]/60 bg-[#fff3f1] text-[#b42318]'
                            : 'border-black/10 bg-[#f4f4f1] text-[#111111]'
                        }`}
                      >
                        {edited ? `+ ${skill}` : skill}
                      </span>
                    )
                  })}
                </div>
              </section>

              {/* Evidence */}
              <section className="rounded-[24px] border border-black/10 bg-white p-6 space-y-4">
                <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#6e6e6e]">
                  Linked evidence ({result.payload.evidence?.length ?? 0})
                </p>
                {!result.payload.evidence || result.payload.evidence.length === 0 ? (
                  <p className="text-[13.5px] text-[#666]">No evidence records attached to this card.</p>
                ) : (
                  <div className="divide-y divide-black/10">
                    {result.payload.evidence.map((ev, i) => (
                      <div key={`${ev.title}-${i}`} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[14px] font-medium text-[#111111]">{ev.title}</p>
                          <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 font-mono text-[11px] text-[#333]">
                            {ev.status}
                          </span>
                        </div>
                        <p className="text-[12.5px] text-[#555]">
                          {ev.source}
                          {ev.note ? ` · ${ev.note}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Summary & Limits */}
              <section className="rounded-[24px] border border-black/10 bg-white p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.07em] text-[#6e6e6e]">
                    <Globe size={13} /> Summary &amp; limits
                  </span>
                  <div className="inline-flex rounded-full border border-black/12 p-0.5">
                    <button
                      type="button"
                      onClick={() => setLang('en')}
                      className={`rounded-full px-3 py-1 text-[11.5px] font-medium cursor-pointer ${
                        lang === 'en' ? 'bg-[#111111] text-white' : 'text-[#555]'
                      }`}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => setLang('hi')}
                      className={`rounded-full px-3 py-1 text-[11.5px] font-medium cursor-pointer ${
                        lang === 'hi' ? 'bg-[#111111] text-white' : 'text-[#555]'
                      }`}
                    >
                      हिन्दी
                    </button>
                  </div>
                </div>
                {(lang === 'en' ? result.payload.summary_en : result.payload.summary_hi) && (
                  <p className="text-[14.5px] leading-[1.6] text-[#111111]">
                    {lang === 'en' ? result.payload.summary_en : result.payload.summary_hi}
                  </p>
                )}
                <div className="rounded-xl border border-black/10 bg-[#f3f2ee] p-4 text-[13px] leading-[1.55] text-[#333]">
                  <p className="font-medium text-[#b43600] inline-flex items-center gap-1.5 mb-1">
                    <ShieldAlert size={14} /> {lang === 'en' ? 'Limits' : 'सीमाएँ'}
                  </p>
                  <p>{lang === 'en' ? result.limits_en : result.limits_hi}</p>
                </div>
              </section>
            </div>

            <div className="xl:col-span-4 space-y-6">
              {/* Scoped fields shared with THIS employer only */}
              <section className="rounded-[24px] border border-black/10 bg-white p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#6e6e6e]">
                    Fields shared
                  </p>
                  {result.employer_name && (
                    <span className="rounded-full bg-[#111111] px-2.5 py-0.5 text-[10.5px] font-medium text-white truncate max-w-[140px]">
                      {result.employer_name}
                    </span>
                  )}
                </div>

                {(['name', 'college', 'email', 'phone'] as const).map((field) => {
                  const shared = result.shared_fields[field]
                  return (
                    <div
                      key={field}
                      className="rounded-xl border border-black/10 bg-[#fafafa] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12.5px]"
                    >
                      <span className="capitalize text-[#555]">{field}</span>
                      {shared && shared.value ? (
                        <span className="inline-flex items-center gap-1 font-medium text-[#166534] truncate">
                          <Eye size={12} /> {shared.value}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#777]">
                          <EyeOff size={12} /> Hidden
                        </span>
                      )}
                    </div>
                  )
                })}

                <button
                  type="button"
                  onClick={onGoDashboard}
                  className="w-full min-h-[38px] rounded-full border border-black/15 text-[12px] font-medium text-[#111111] hover:bg-black/5 cursor-pointer"
                >
                  Open Dashboard
                </button>
              </section>

              {/* QR code */}
              <section className="rounded-[24px] border border-black/10 bg-white p-6 flex flex-col items-center text-center gap-3">
                <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#6e6e6e]">
                  QR Code
                </p>
                <div className="rounded-2xl border border-black/10 bg-white p-3">
                  <QRCodeSVG value={qrValue} size={132} fgColor="#111111" bgColor="#ffffff" />
                </div>
                <p className="font-mono text-[10.5px] text-[#666]">{result.card_id}</p>
              </section>

              {/* Proves / Digest */}
              <section className="rounded-[24px] border border-black/10 bg-white p-5 space-y-2.5 text-[12px]">
                <p className="font-medium text-[#166534] inline-flex items-center gap-1.5">
                  <ShieldCheck size={14} /> Integrity verified by server
                </p>
                <p className="font-mono text-[10.5px] text-[#555] break-all">
                  sha256: {result.payload_sha256}
                </p>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
