import type { TrustLevel, ValidationStatus } from '../lib/types'

export function StatusPill({ status }: { status: ValidationStatus }) {
  const styles: Record<ValidationStatus, string> = {
    accepted: 'border-[#60a8c0]/50 bg-[#60a8c0]/12 text-[#174857]',
    needs_review: 'border-[#c0c0c0] bg-[#f0f0f0] text-[#3a3a3a]',
    flagged: 'border-[#ff4800]/45 bg-[#ff4800]/10 text-[#9c2b00]',
  }
  const labels: Record<ValidationStatus, string> = {
    accepted: 'Accepted',
    needs_review: 'Needs review',
    flagged: 'Flagged',
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium ${styles[status]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === 'accepted'
            ? 'bg-[#60a8c0]'
            : status === 'flagged'
              ? 'bg-[#ff4800]'
              : 'bg-[#6e6e6e]'
        }`}
        aria-hidden="true"
      />
      {labels[status]}
    </span>
  )
}

export function TrustBadge({ level }: { level: TrustLevel }) {
  const styles: Record<TrustLevel, string> = {
    High: 'border-[#000000]/20 bg-[#000000] text-[#fafafa]',
    Medium: 'border-[#60a8c0]/45 bg-[#60a8c0]/12 text-[#174857]',
    Low: 'border-[#c0c0c0] bg-[#f0f0f0] text-[#555555]',
  }
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[12px] font-medium ${styles[level]}`}
    >
      {level} trust
    </span>
  )
}
