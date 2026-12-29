export type PersonaType = 'genuine' | 'padded' | 'scripted' | 'borderline'

export type TrustLevel = 'High' | 'Medium' | 'Low'

export type ValidationStatus = 'accepted' | 'flagged' | 'needs_review'

export interface ActivityEvent {
  event_id: string
  session_id: string
  timestamp: string
  offset_seconds: number
  action: 'open_file' | 'edit_code' | 'run_test' | 'paste_block' | 'idle' | 'workflow_run' | 'commit_artifact'
  summary: string
  artifact_hash: string
  outcome: 'pass' | 'fail' | 'neutral'
  paste_chars?: number
  prev_hash: string
}

export interface SessionRecord {
  session_id: string
  persona_id: string
  persona_type: PersonaType
  title: string
  skill_tag: string
  date: string
  duration_minutes: number
  trust_level: TrustLevel
  output_commits: number
  tests_passed: number
  tests_failed: number
  large_paste_count: number
  max_similarity_score: number // 0 to 1 vs other users' work
  has_passing_artifact: boolean
  hash_chain_valid: boolean
  ground_truth: 'genuine' | 'fake' | 'uncertain'
  events: ActivityEvent[]
}

export interface ValidationFlag {
  code: string
  label: string
  severity: 'info' | 'warning' | 'critical'
  detail: string
}

export interface ValidationResult {
  session_id: string
  status: ValidationStatus
  confidence: number
  timing_variance: number
  output_per_hour: number
  flags: ValidationFlag[]
  summary: string
}

export interface SkillClaim {
  claim_id: string
  skill: string
  statement: string
  evidence_session_ids: string[]
  trust_level: TrustLevel
  status: ValidationStatus
  reason: string
}

export interface SaltedCommitment {
  field: 'name' | 'college'
  hash: string
}

export interface SignedPayload {
  card_id: string
  issued_at: string
  signer_name: string
  signer_key_id: string
  source_note: string
  persona_type: PersonaType
  skills: string[]
  claims: SkillClaim[]
  evidence_level: TrustLevel
  disclosed_fields: string[]
  hidden_commitments: SaltedCommitment[]
  summary_en: string
  summary_hi: string
  limitations_en: string
  limitations_hi: string
  hash_chain_head: string
}

export interface SignedCard {
  payload: SignedPayload
  signature_hex: string
  public_key_hex: string
  private_secrets: {
    name: string
    name_salt: string
    college: string
    college_salt: string
  }
}

export interface ReviewerDecision {
  session_id: string
  decision: 'approved' | 'rejected'
  note: string
  decided_at: string
}

export interface ShareGrant {
  grant_id: string
  employer_name: string
  card_id: string
  reveal_name: boolean
  reveal_college: boolean
  created_at: string
  url: string
}

export interface PersonaProfile {
  id: string
  persona_type: PersonaType
  label: string
  hidden_name: string
  hidden_college: string
  tagline: string
  expected_outcome: string
  summary_en: string
  summary_hi: string
}
