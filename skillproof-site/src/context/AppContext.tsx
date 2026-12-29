import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  commitField,
  generateDemoKeypair,
  randomSaltHex,
  sha256Hex,
  signPayload,
} from '../lib/crypto'
import { computeMetrics, validateSession } from '../lib/validation'
import {
  LIMITATIONS_EN,
  LIMITATIONS_HI,
  PERSONAS,
  SAMPLE_SESSIONS,
} from '../data/sampleData'
import type {
  PersonaType,
  ReviewerDecision,
  SessionRecord,
  ShareGrant,
  SignedCard,
  SignedPayload,
  SkillClaim,
  ValidationResult,
} from '../lib/types'

export interface ExternalReviewItem {
  id: string
  source: 'github'
  repoLabel: string
  repoUrl: string
  title: string
  reasons: string[]
  createdAt: string
}

interface AppContextValue {
  sessions: SessionRecord[]
  validations: Record<string, ValidationResult>
  metrics: ReturnType<typeof computeMetrics>
  cards: Record<PersonaType, SignedCard> | null
  keyReady: boolean
  signerKeyId: string
  // Dashboard state
  consentGiven: boolean
  setConsentGiven: (v: boolean) => void
  selectedSessionIds: string[]
  toggleSessionId: (id: string) => void
  revealNameDefault: boolean
  setRevealNameDefault: (v: boolean) => void
  revealCollegeDefault: boolean
  setRevealCollegeDefault: (v: boolean) => void
  shareGrants: ShareGrant[]
  createShareGrant: (employerName: string, revealName: boolean, revealCollege: boolean) => ShareGrant
  // Reviewer queue state
  decisions: Record<string, ReviewerDecision>
  submitDecision: (sessionId: string, decision: 'approved' | 'rejected', note: string) => void
  externalReviewItems: ExternalReviewItem[]
  addGithubWarningToQueue: (item: Omit<ExternalReviewItem, 'id' | 'createdAt'>) => void
  // Active card selection
  activePersona: PersonaType
  setActivePersona: (p: PersonaType) => void
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [sessions] = useState<SessionRecord[]>(SAMPLE_SESSIONS)
  const [cards, setCards] = useState<Record<PersonaType, SignedCard> | null>(null)
  const [signerKeyId, setSignerKeyId] = useState<string>('demo-ed25519-loading')
  const [consentGiven, setConsentGiven] = useState<boolean>(false)
  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>(
    SAMPLE_SESSIONS.filter((s) => s.persona_type === 'genuine').map((s) => s.session_id),
  )
  const [revealNameDefault, setRevealNameDefault] = useState<boolean>(false)
  const [revealCollegeDefault, setRevealCollegeDefault] = useState<boolean>(false)
  const [shareGrants, setShareGrants] = useState<ShareGrant[]>([])
  const [decisions, setDecisions] = useState<Record<string, ReviewerDecision>>({})
  const [externalReviewItems, setExternalReviewItems] = useState<ExternalReviewItem[]>([])
  const [activePersona, setActivePersona] = useState<PersonaType>('genuine')

  const validations = useMemo(() => {
    const map: Record<string, ValidationResult> = {}
    for (const s of sessions) {
      map[s.session_id] = validateSession(s)
    }
    return map
  }, [sessions])

  const metrics = useMemo(() => computeMetrics(sessions, validations), [sessions, validations])

  // Generate a real Ed25519 demo keypair and sign all 4 persona cards
  useEffect(() => {
    let cancelled = false
    async function buildCards() {
      const kp = await generateDemoKeypair()
      const built = {} as Record<PersonaType, SignedCard>

      for (const persona of PERSONAS) {
        const personaSessions = sessions.filter((s) => s.persona_type === persona.persona_type)
        const skills = Array.from(new Set(personaSessions.map((s) => s.skill_tag)))
        const claims: SkillClaim[] = personaSessions.map((s) => {
          const v = validations[s.session_id]
          return {
            claim_id: `clm-${s.session_id}`,
            skill: s.skill_tag,
            statement: s.title,
            evidence_session_ids: [s.session_id],
            trust_level: s.trust_level,
            status: v.status,
            reason: v.summary,
          }
        })

        const nameSalt = randomSaltHex(12)
        const collegeSalt = randomSaltHex(12)
        const nameHash = await commitField(persona.hidden_name, nameSalt)
        const collegeHash = await commitField(persona.hidden_college, collegeSalt)

        const evidenceLevel =
          persona.persona_type === 'genuine'
            ? 'High'
            : persona.persona_type === 'borderline'
              ? 'Medium'
              : 'Low'

        const chainHead = await sha256Hex(
          personaSessions.map((s) => s.events[s.events.length - 1]?.artifact_hash ?? s.session_id).join('|'),
        )

        const payload: SignedPayload = {
          card_id: `SP-${persona.persona_type.toUpperCase()}-2026`,
          issued_at: '2026-12-27T12:00:00Z',
          signer_name: 'SkillProof Demo Signer (Client-side)',
          signer_key_id: kp.keyId,
          source_note: 'Synthetic Rings-format activity log (Sample data)',
          persona_type: persona.persona_type,
          skills,
          claims,
          evidence_level: evidenceLevel,
          disclosed_fields: ['skills', 'evidence_level', 'claims', 'signer_key_id'],
          hidden_commitments: [
            { field: 'name', hash: nameHash },
            { field: 'college', hash: collegeHash },
          ],
          summary_en: persona.summary_en,
          summary_hi: persona.summary_hi,
          limitations_en: LIMITATIONS_EN,
          limitations_hi: LIMITATIONS_HI,
          hash_chain_head: chainHead.slice(0, 24),
        }

        const signature_hex = await signPayload(payload, kp.privateKey)
        built[persona.persona_type] = {
          payload,
          signature_hex,
          public_key_hex: kp.publicKeyHex,
          private_secrets: {
            name: persona.hidden_name,
            name_salt: nameSalt,
            college: persona.hidden_college,
            college_salt: collegeSalt,
          },
        }
      }

      if (!cancelled) {
        setSignerKeyId(kp.keyId)
        setCards(built)
      }
    }

    void buildCards()
    return () => {
      cancelled = true
    }
  }, [sessions, validations])

  const toggleSessionId = (id: string) => {
    setSelectedSessionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const createShareGrant = (
    employerName: string,
    revealName: boolean,
    revealCollege: boolean,
  ): ShareGrant => {
    const grantId = `emp-${Math.random().toString(36).slice(2, 8)}`
    const params = new URLSearchParams()
    params.set('persona', 'genuine')
    params.set('employer', employerName.trim() || 'Hiring Team')
    params.set('grant', grantId)
    if (revealName) params.set('reveal_name', '1')
    if (revealCollege) params.set('reveal_college', '1')

    const grant: ShareGrant = {
      grant_id: grantId,
      employer_name: employerName.trim() || 'Hiring Team',
      card_id: 'SP-GENUINE-2026',
      reveal_name: revealName,
      reveal_college: revealCollege,
      created_at: new Date().toISOString(),
      url: `/verify?${params.toString()}`,
    }
    setShareGrants((prev) => [grant, ...prev])
    return grant
  }

  const submitDecision = (sessionId: string, decision: 'approved' | 'rejected', note: string) => {
    setDecisions((prev) => ({
      ...prev,
      [sessionId]: {
        session_id: sessionId,
        decision,
        note: note.trim(),
        decided_at: new Date().toISOString(),
      },
    }))
  }

  const addGithubWarningToQueue = (item: Omit<ExternalReviewItem, 'id' | 'createdAt'>) => {
    const id = `gh-${Date.now().toString(36)}`
    setExternalReviewItems((prev) => {
      if (prev.some((existing) => existing.repoUrl === item.repoUrl)) {
        return prev
      }
      return [
        {
          ...item,
          id,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]
    })
  }

  return (
    <AppContext.Provider
      value={{
        sessions,
        validations,
        metrics,
        cards,
        keyReady: Boolean(cards),
        signerKeyId,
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
        decisions,
        submitDecision,
        externalReviewItems,
        addGithubWarningToQueue,
        activePersona,
        setActivePersona,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
