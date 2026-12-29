import type { SessionRecord, ValidationFlag, ValidationResult } from './types'

export function computeGapVariance(offsets: number[]): number {
  if (offsets.length < 3) return 1
  const gaps: number[] = []
  for (let i = 1; i < offsets.length; i++) {
    gaps.push(Math.max(0.1, offsets[i] - offsets[i - 1]))
  }
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length
  if (mean === 0) return 0
  const variance = gaps.reduce((sum, g) => sum + (g - mean) ** 2, 0) / gaps.length
  const std = Math.sqrt(variance)
  return Number((std / mean).toFixed(2))
}

export function validateSession(session: SessionRecord): ValidationResult {
  const flags: ValidationFlag[] = []
  const offsets = session.events.map((e) => e.offset_seconds)
  const timingCv = computeGapVariance(offsets)
  const hours = Math.max(0.1, session.duration_minutes / 60)
  const outputPerHour = Number((session.output_commits / hours).toFixed(2))
  const idleCount = session.events.filter((e) => e.action === 'idle').length
  const idleRatio = session.events.length ? idleCount / session.events.length : 0

  // 1. Broken hash chain
  if (!session.hash_chain_valid) {
    flags.push({
      code: 'BROKEN_HASH_CHAIN',
      label: 'Edited log detected',
      severity: 'critical',
      detail: 'One or more event hashes do not match the previous event hash.',
    })
  }

  // 2. Scripted timing regularity
  if (timingCv < 0.16 && session.events.length >= 4) {
    flags.push({
      code: 'TIMING_TOO_REGULAR',
      label: 'Robotic timing gaps',
      severity: 'critical',
      detail: `Gap variation is ${timingCv} (below 0.16 threshold), suggesting automated replay.`,
    })
  }

  // 3. Impossible speed with zero retries
  if (
    session.duration_minutes <= 14 &&
    session.output_commits >= 4 &&
    session.tests_failed === 0 &&
    session.large_paste_count >= 1
  ) {
    flags.push({
      code: 'NO_RETRIES_FAST',
      label: 'No errors or retries',
      severity: 'warning',
      detail: 'Multiple outputs completed unusually fast with zero failed test runs.',
    })
  }

  // 4. Padded session
  if (session.duration_minutes >= 90 && (outputPerHour < 1.35 || idleRatio >= 0.35)) {
    flags.push({
      code: 'PADDED_SESSION',
      label: 'Padded session',
      severity: 'critical',
      detail: `${session.duration_minutes}m logged with ${session.output_commits} commit(s) and ${Math.round(idleRatio * 100)}% idle events.`,
    })
  }

  // 5. Copied work / high similarity
  if (session.max_similarity_score >= 0.8) {
    flags.push({
      code: 'COPIED_WORK_HIGH',
      label: 'High similarity to existing work',
      severity: 'critical',
      detail: `MinHash similarity score ${Math.round(session.max_similarity_score * 100)}% exceeds the 80% flag threshold.`,
    })
  } else if (session.max_similarity_score >= 0.52) {
    flags.push({
      code: 'COPIED_WORK_BORDERLINE',
      label: 'Moderate code similarity',
      severity: 'warning',
      detail: `Similarity score ${Math.round(session.max_similarity_score * 100)}% needs a human check for legitimate template reuse.`,
    })
  }

  // 6. Large paste followed by real edits (uncertain -> human review)
  const hasEditsAfterPaste = (() => {
    const pasteIdx = session.events.findIndex((e) => e.action === 'paste_block')
    if (pasteIdx === -1) return false
    return session.events
      .slice(pasteIdx + 1)
      .some((e) => e.action === 'edit_code' || e.action === 'run_test')
  })()

  if (session.large_paste_count >= 1 && session.max_similarity_score < 0.8) {
    if (hasEditsAfterPaste && session.tests_passed >= 1 && timingCv >= 0.25) {
      flags.push({
        code: 'LARGE_PASTE_WITH_EDITS',
        label: 'Large paste with later edits',
        severity: 'warning',
        detail: 'A large block was pasted, then edited and tested locally. Needs human review.',
      })
    } else if (session.max_similarity_score >= 0.65) {
      flags.push({
        code: 'UNEXPLAINED_PASTE',
        label: 'Large paste without iteration',
        severity: 'warning',
        detail: 'Large code paste with minimal follow-up editing.',
      })
    }
  }

  // 7. Unsupported claim
  if (!session.has_passing_artifact && session.tests_passed === 0) {
    flags.push({
      code: 'UNSUPPORTED_CLAIM',
      label: 'Unsupported claim',
      severity: 'critical',
      detail: 'Task marked complete without a linked passing test or verified output artifact.',
    })
  }

  const criticalCount = flags.filter((f) => f.severity === 'critical').length
  const warningCount = flags.filter((f) => f.severity === 'warning').length

  if (criticalCount > 0) {
    return {
      session_id: session.session_id,
      status: 'flagged',
      confidence: Math.min(0.97, 0.72 + criticalCount * 0.12),
      timing_variance: timingCv,
      output_per_hour: outputPerHour,
      flags,
      summary: flags[0].label,
    }
  }

  if (warningCount > 0) {
    return {
      session_id: session.session_id,
      status: 'needs_review',
      confidence: 0.56,
      timing_variance: timingCv,
      output_per_hour: outputPerHour,
      flags,
      summary: 'Borderline evidence — routed to human review.',
    }
  }

  return {
    session_id: session.session_id,
    status: 'accepted',
    confidence: 0.91,
    timing_variance: timingCv,
    output_per_hour: outputPerHour,
    flags: [],
    summary: 'Natural pacing, verified hash chain, and passing output artifact.',
  }
}

export function computeMetrics(
  sessions: SessionRecord[],
  validations: Record<string, ValidationResult>,
) {
  const labeled = sessions.filter((s) => s.ground_truth === 'genuine' || s.ground_truth === 'fake')
  let correct = 0
  let genuineTotal = 0
  let falsePositives = 0

  for (const s of labeled) {
    const v = validations[s.session_id]
    if (!v) continue
    if (s.ground_truth === 'genuine') {
      genuineTotal += 1
      if (v.status === 'accepted') correct += 1
      if (v.status === 'flagged') falsePositives += 1
    } else if (s.ground_truth === 'fake') {
      if (v.status === 'flagged') correct += 1
    }
  }

  const accuracy = labeled.length ? Math.round((correct / labeled.length) * 100) : 0
  const fpRate = genuineTotal ? Math.round((falsePositives / genuineTotal) * 100) : 0

  return {
    totalSessions: sessions.length,
    labeledSessions: labeled.length,
    correct,
    accuracy,
    genuineTotal,
    falsePositives,
    fpRate,
    needsReviewCount: sessions.filter((s) => validations[s.session_id]?.status === 'needs_review').length,
    flaggedCount: sessions.filter((s) => validations[s.session_id]?.status === 'flagged').length,
    acceptedCount: sessions.filter((s) => validations[s.session_id]?.status === 'accepted').length,
  }
}
