// Pluggable adapter interface for Rings desktop activity logs.
// Replace SimulatedRingsAdapter with a live Rings IPC/API adapter once connected.

import { PERSONAS, SAMPLE_SESSIONS } from '../data/sampleData'
import { validateSession } from './validation'
import type { PersonaType, SessionRecord, ValidationResult } from './types'

export interface RingsPersonaBundle {
  personaType: PersonaType
  label: string
  tagline: string
  sessions: SessionRecord[]
  validations: Record<string, ValidationResult>
  overallOutcome: 'Strong evidence' | 'Needs human review' | 'Suspicious'
  cardId: string
  summary: string
}

export interface RingsAdapter {
  readonly isSimulated: boolean
  readonly sourceLabel: string
  fetchPersonaBundle(persona: PersonaType): Promise<RingsPersonaBundle>
  listPersonas(): { key: PersonaType; label: string; tagline: string }[]
}

export class SimulatedRingsAdapter implements RingsAdapter {
  readonly isSimulated = true
  readonly sourceLabel = 'Simulated preview: Rings is not connected yet.'

  listPersonas() {
    return PERSONAS.map((p) => ({
      key: p.persona_type,
      label: p.label,
      tagline: p.tagline,
    }))
  }

  async fetchPersonaBundle(persona: PersonaType): Promise<RingsPersonaBundle> {
    const profile = PERSONAS.find((p) => p.persona_type === persona) ?? PERSONAS[0]
    const sessions = SAMPLE_SESSIONS.filter((s) => s.persona_type === persona)
    const validations: Record<string, ValidationResult> = {}
    let flagged = 0
    let needsReview = 0

    for (const s of sessions) {
      const v = validateSession(s)
      validations[s.session_id] = v
      if (v.status === 'flagged') flagged += 1
      if (v.status === 'needs_review') needsReview += 1
    }

    const overallOutcome: RingsPersonaBundle['overallOutcome'] =
      flagged >= 1
        ? 'Suspicious'
        : needsReview >= 1
          ? 'Needs human review'
          : 'Strong evidence'

    return {
      personaType: persona,
      label: profile.label,
      tagline: profile.tagline,
      sessions,
      validations,
      overallOutcome,
      cardId: `SP-${persona.toUpperCase()}-2026`,
      summary: profile.summary_en,
    }
  }
}

export const defaultRingsAdapter: RingsAdapter = new SimulatedRingsAdapter()
