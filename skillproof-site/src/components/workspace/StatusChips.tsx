import type { TrustLevel, ValidationStatus } from '../../lib/types'

export function StatusChip({ status }: { status: ValidationStatus }) {
  const styles: Record<ValidationStatus, string> = {
    accepted: 'border-[#15803d]/30 bg-[#15803d]/10 text-[#166534]',
    needs_review: 'border-[#d97706]/40 bg-[#fff8ec] text-[#b45309]',
    flagged: 'border-[#d92d20]/40 bg-[#fff3f1] text-[#b42318]',
  }
  const labels: Record<ValidationStatus, string> = {
    accepted: 'Accepted',
    needs_review: 'Needs review',
    flagged: 'Flagged',
  }
  const dots: Record<ValidationStatus, string> = {
    accepted: 'bg-[#15803d]',
    needs_review: 'bg-[#d97706]',
    flagged: 'bg-[#d92d20]',
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium ${styles[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dots[status]}`} aria-hidden="true" />
      {labels[status]}
    </span>
  )
}

export function TrustChip({ level }: { level: TrustLevel }) {
  const styles: Record<TrustLevel, string> = {
    High: 'bg-[#111111] text-white border-[#111111]',
    Medium: 'bg-[#60a8c0]/15 text-[#174857] border-[#60a8c0]/40',
    Low: 'bg-black/[0.05] text-[#555555] border-black/10',
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium ${styles[level]}`}
    >
      {level} trust
    </span>
  )
}
