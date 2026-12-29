import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  GitBranch,
  HelpCircle,
  Loader2,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import {
  analyzeGithubRepo,
  checkNewChallengeCommit,
  clearGithubCache,
  GithubApiError,
  verifyOwnershipCode,
  type CheckVerdict,
  type GithubAnalysisReport,
} from '../../lib/githubAnalyzer'
import { ProjectZipAndClaimsPanel } from './ProjectZipAndClaimsPanel'
import { ResumeQuickUpload } from './ResumeQuickUpload'

function VerdictBadge({ verdict }: { verdict: CheckVerdict }) {
  const styles: Record<CheckVerdict, string> = {
    Pass: 'bg-[#15803d]/10 border-[#15803d]/30 text-[#166534]',
    Warning: 'bg-[#fff8ec] border-[#d97706]/45 text-[#b45309]',
    'Not checked': 'bg-black/[0.05] border-black/12 text-[#555555]',
  }
  const icons: Record<CheckVerdict, typeof CheckCircle2> = {
    Pass: CheckCircle2,
    Warning: AlertTriangle,
    'Not checked': HelpCircle,
  }
  const Icon = icons[verdict]

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium shrink-0 ${styles[verdict]}`}
    >
      <Icon size={12} />
      {verdict}
    </span>
  )
}

function CommitSparkline({ dates }: { dates: string[] }) {
  if (dates.length === 0) return null
  const sorted = [...dates].sort()
  // Bucket commits into 12 bins
  const times = sorted.map((d) => new Date(d).getTime())
  const min = times[0]
  const max = times[times.length - 1]
  const bins = new Array(12).fill(0)
  for (const t of times) {
    const idx = max === min ? 6 : Math.min(11, Math.floor(((t - min) / (max - min)) * 12))
    bins[idx] += 1
  }
  const peak = Math.max(1, ...bins)

  return (
    <div className="rounded-2xl border border-black/10 bg-[#fafafa] p-4 space-y-2">
      <div className="flex items-center justify-between text-[11px] font-mono text-[#6e6e6e]">
        <span>Recent commit distribution ({dates.length} commits)</span>
        <span>
          {new Date(min).toLocaleDateString()} → {new Date(max).toLocaleDateString()}
        </span>
      </div>
      <div className="flex items-end gap-1.5 h-12">
        {bins.map((count, i) => (
          <div
            key={i}
            className="flex-1 rounded-t-md bg-[#111111] transition-all"
            style={{
              height: count === 0 ? '4px' : `${Math.max(16, (count / peak) * 100)}%`,
              opacity: count === 0 ? 0.12 : 0.85,
              backgroundColor: count === peak && count > 1 ? '#ff4800' : '#111111',
            }}
            title={`${count} commit(s)`}
          />
        ))}
      </div>
    </div>
  )
}

export function WithoutRingsTab({ onOpenReviewQueue }: { onOpenReviewQueue: () => void }) {
  const { addGithubWarningToQueue } = useApp()

  const [repoUrl, setRepoUrl] = useState('')
  const [username, setUsername] = useState('')
  const [refReposText, setRefReposText] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [report, setReport] = useState<GithubAnalysisReport | null>(null)
  const [queued, setQueued] = useState(false)

  // Ownership live re-check
  const [checkingOwner, setCheckingOwner] = useState(false)
  const [ownerStatus, setOwnerStatus] = useState<string | null>(null)

  // 10-minute understanding challenge timer & commit poll
  const [challengeStartedAt, setChallengeStartedAt] = useState<string | null>(null)
  const [secondsLeft, setSecondsLeft] = useState<number>(600)
  const [challengeAnswers, setChallengeAnswers] = useState<Record<string, string>>({})
  const [challengeCommitMsg, setChallengeCommitMsg] = useState<string | null>(null)
  const [checkingChallenge, setCheckingChallenge] = useState(false)

  useEffect(() => {
    if (!challengeStartedAt || secondsLeft <= 0) return
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1))
    }, 1000)
    return () => window.clearInterval(id)
  }, [challengeStartedAt, secondsLeft])

  const runAnalysis = async (opts?: { forceFresh?: boolean; url?: string; user?: string }) => {
    const targetUrl = opts?.url ?? repoUrl
    const targetUser = opts?.user ?? username
    const refs = refReposText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean)

    setLoading(true)
    setError(null)
    setQueued(false)
    setOwnerStatus(null)
    setChallengeCommitMsg(null)
    try {
      const result = await analyzeGithubRepo(targetUrl, targetUser, refs, {
        forceFresh: opts?.forceFresh,
      })
      setReport(result)
    } catch (err) {
      if (err instanceof GithubApiError) {
        setError(err.message)
      } else {
        setError('Network error while contacting GitHub API. Please check your connection.')
      }
      setReport(null)
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyOwner = async () => {
    if (!report) return
    setCheckingOwner(true)
    const res = await verifyOwnershipCode(
      report.owner,
      report.repo,
      report.defaultBranch,
      report.ownershipCode,
    )
    setCheckingOwner(false)
    if (res.error) {
      setOwnerStatus(res.error)
      return
    }
    if (res.found) {
      setOwnerStatus(`Verified! Code found at ${res.url}`)
      setReport({
        ...report,
        checks: report.checks.map((c) =>
          c.id === 'ownership'
            ? {
                ...c,
                verdict: 'Pass',
                explanation: `Verified control: found one-time code ${report.ownershipCode} inside the repository.`,
                links: res.url ? [{ label: 'Matched file', url: res.url }] : c.links,
              }
            : c,
        ),
      })
    } else {
      setOwnerStatus(
        `Code ${report.ownershipCode} not found yet in README.md or .skillproof-verify on "${report.defaultBranch}".`,
      )
    }
  }

  const handleSendWarnings = () => {
    if (!report) return
    const warnings = report.checks.filter((c) => c.verdict === 'Warning')
    if (warnings.length === 0) return
    addGithubWarningToQueue({
      source: 'github',
      repoLabel: `${report.owner}/${report.repo}`,
      repoUrl: report.repoUrl,
      title: `${report.owner}/${report.repo} (${report.overallVerdict})`,
      reasons: warnings.map((w) => `${w.title}: ${w.explanation}`),
    })
    setQueued(true)
  }

  const handleStartChallenge = () => {
    setChallengeStartedAt(new Date().toISOString())
    setSecondsLeft(600)
    setChallengeCommitMsg(null)
  }

  const handleCheckChallengeCommit = async () => {
    if (!report || !challengeStartedAt) return
    setCheckingChallenge(true)
    const res = await checkNewChallengeCommit(report.owner, report.repo, challengeStartedAt)
    setCheckingChallenge(false)
    if (res.error) {
      setChallengeCommitMsg(res.error)
    } else if (res.found) {
      setChallengeCommitMsg(`New commit detected: "${res.message}"`)
    } else {
      setChallengeCommitMsg('No new commits detected since the 10-minute timer started.')
    }
  }

  const warningCount = report ? report.checks.filter((c) => c.verdict === 'Warning').length : 0
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const secs = String(secondsLeft % 60).padStart(2, '0')

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6e6e6e]">
            Without Rings · Live GitHub REST API Analysis
          </p>
          <h1 className="font-display text-[30px] md:text-[38px] font-medium tracking-[-0.035em] text-[#111111]">
            Analyze a public repo<span className="text-[#ff4800]">.</span>
          </h1>
          <p className="text-[14px] text-[#555] max-w-[62ch]">
            Runs 8 transparent checks with zero API keys in the browser. Name and college stay
            hidden. Missing or rate-limited signals always show <strong>Not checked</strong>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            const sampleUrl = 'https://github.com/sindresorhus/is-plain-obj'
            const sampleUser = 'sindresorhus'
            setRepoUrl(sampleUrl)
            setUsername(sampleUser)
            void runAnalysis({ url: sampleUrl, user: sampleUser })
          }}
          className="inline-flex items-center gap-1.5 min-h-[40px] rounded-full border border-black/15 bg-white px-4 text-[12.5px] font-medium text-[#111111] hover:bg-black/5 cursor-pointer shrink-0"
        >
          <GitBranch size={13} />
          Try sample repo
        </button>
      </div>

      {/* Input form */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void runAnalysis()
        }}
        className="rounded-[24px] border border-black/12 bg-white p-6 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-6 space-y-1.5">
            <label htmlFor="gh-repo" className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#6e6e6e] block">
              Public GitHub Repo URL
            </label>
            <input
              id="gh-repo"
              type="text"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="https://github.com/owner/repo"
              className="w-full min-h-[44px] rounded-full border border-black/18 bg-[#fafafa] px-4 text-[13.5px] text-[#111111]"
            />
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label htmlFor="gh-user" className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#6e6e6e] block">
              GitHub Username
            </label>
            <input
              id="gh-user"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. sindresorhus"
              className="w-full min-h-[44px] rounded-full border border-black/18 bg-[#fafafa] px-4 text-[13.5px] text-[#111111]"
            />
          </div>

          <div className="md:col-span-3 flex items-end">
            <button type="submit" disabled={loading} className="sp-pill-primary w-full">
              {loading ? <Loader2 size={14} className="animate-spin" /> : null}
              {loading ? 'Analyzing…' : 'Run 8 checks'}
            </button>
          </div>
        </div>

        <div className="space-y-1.5 pt-1">
          <label htmlFor="gh-refs" className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#6e6e6e] block">
            Optional reference repo URLs for copy check (comma or newline separated)
          </label>
          <input
            id="gh-refs"
            type="text"
            value={refReposText}
            onChange={(e) => setRefReposText(e.target.value)}
            placeholder="https://github.com/ref-owner/ref-repo (libraries, lockfiles & assets ignored)"
            className="w-full min-h-[40px] rounded-full border border-black/12 bg-[#fafafa] px-4 text-[12.5px] text-[#111111]"
          />
        </div>
      </form>

      {/* Clear error state */}
      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#d92d20]/40 bg-[#fff3f1] px-5 py-4 text-[13.5px] text-[#b42318] flex items-start gap-2.5"
        >
          <AlertTriangle size={17} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Results */}
      {report && (
        <div className="space-y-6">
          {/* Overall verdict banner */}
          <section
            className={`rounded-[26px] border p-6 md:p-8 space-y-4 ${
              report.overallVerdict === 'Strong evidence'
                ? 'bg-white border-[#15803d]/40'
                : report.overallVerdict === 'Needs human review'
                  ? 'bg-[#fff8ec] border-[#d97706]/45'
                  : 'bg-[#fff3f1] border-[#d92d20]/45'
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#6e6e6e]">
                  {report.owner}/{report.repo} ·{' '}
                  {report.fromCache ? 'Cached result' : `Live (${report.apiCallsMade} API calls)`}
                  {report.rateLimitRemaining !== null
                    ? ` · ${report.rateLimitRemaining} req left`
                    : ''}
                </p>
                <h2
                  className={`font-display text-[32px] md:text-[40px] font-medium tracking-[-0.035em] leading-none ${
                    report.overallVerdict === 'Strong evidence'
                      ? 'text-[#166534]'
                      : report.overallVerdict === 'Needs human review'
                        ? 'text-[#b45309]'
                        : 'text-[#b42318]'
                  }`}
                >
                  {report.overallVerdict}
                </h2>
                <p className="text-[14px] text-[#444] pt-1">{report.summaryLine}</p>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void runAnalysis({ forceFresh: true })}
                  className="inline-flex items-center gap-1.5 min-h-[40px] rounded-full border border-black/15 bg-white px-4 text-[12px] font-medium text-[#111111] hover:bg-black/5 cursor-pointer"
                >
                  <RefreshCw size={13} /> Refresh
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearGithubCache()
                    setReport(null)
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[40px] rounded-full border border-black/15 bg-white px-4 text-[12px] font-medium text-[#555] hover:bg-black/5 cursor-pointer"
                >
                  <Trash2 size={13} /> Clear cache
                </button>
                {warningCount > 0 && (
                  <button
                    type="button"
                    onClick={queued ? onOpenReviewQueue : handleSendWarnings}
                    className="sp-pill-primary min-h-[40px] px-5 text-[12px]"
                  >
                    <Send size={13} />
                    {queued ? 'View in Review Queue' : `Send ${warningCount} warning(s) to queue`}
                  </button>
                )}
              </div>
            </div>

            <CommitSparkline dates={report.commits.map((c) => c.date)} />
          </section>

          {/* 8 Checks grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {report.checks.map((chk) => (
              <article
                key={chk.id}
                className="rounded-[24px] border border-black/10 bg-white p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display text-[19px] font-medium text-[#111111]">
                      {chk.title}
                    </h3>
                    <VerdictBadge verdict={chk.verdict} />
                  </div>
                  <p className="text-[13.5px] leading-[1.55] text-[#444]">{chk.explanation}</p>
                  {chk.metrics && chk.metrics.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {chk.metrics.map((m) => (
                        <span
                          key={m}
                          className="rounded-full bg-[#f4f4f1] border border-black/8 px-2.5 py-0.5 font-mono text-[10.5px] text-[#333]"
                        >
                          {m}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  {chk.id === 'ownership' && chk.verdict !== 'Pass' && (
                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        onClick={handleVerifyOwner}
                        disabled={checkingOwner}
                        className="inline-flex items-center gap-1.5 min-h-[36px] rounded-full bg-[#111111] px-4 text-[12px] font-medium text-white hover:bg-[#2a2a2a] cursor-pointer"
                      >
                        {checkingOwner && <Loader2 size={12} className="animate-spin" />}
                        Verify control
                      </button>
                      {ownerStatus && <p className="text-[11.5px] text-[#555]">{ownerStatus}</p>}
                    </div>
                  )}

                  {chk.links.length > 0 && (
                    <div className="flex flex-wrap gap-x-3 gap-y-1 pt-2 border-t border-black/8">
                      {chk.links.map((lk) => (
                        <a
                          key={lk.url + lk.label}
                          href={lk.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[12px] font-medium text-[#111111] underline decoration-black/25 hover:text-[#ff4800]"
                        >
                          {lk.label}
                          <ExternalLink size={11} />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>

          {/* Interactive Understanding Challenge */}
          <section className="rounded-[26px] border border-black/12 bg-white p-6 md:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#ff4800]">
                  Understanding Challenge · Reviewer Judged
                </p>
                <h3 className="font-display text-[24px] font-medium text-[#111111]">
                  3 questions about the code + 10-minute edit
                </h3>
              </div>

              <div className="flex items-center gap-2">
                {!challengeStartedAt ? (
                  <button
                    type="button"
                    onClick={handleStartChallenge}
                    className="sp-pill-primary min-h-[40px] px-5 text-[12.5px]"
                  >
                    <Clock size={14} /> Start 10-min challenge
                  </button>
                ) : (
                  <>
                    <span className="rounded-full bg-[#111111] px-4 py-2 font-mono text-[13px] font-medium text-white">
                      {mins}:{secs}
                    </span>
                    <button
                      type="button"
                      onClick={handleCheckChallengeCommit}
                      disabled={checkingChallenge}
                      className="inline-flex items-center gap-1.5 min-h-[40px] rounded-full border border-black/15 px-4 text-[12px] font-medium text-[#111111] hover:bg-black/5 cursor-pointer"
                    >
                      {checkingChallenge && <Loader2 size={12} className="animate-spin" />}
                      Check new commit
                    </button>
                  </>
                )}
              </div>
            </div>

            <p className="text-[13.5px] text-[#444] rounded-xl bg-[#fafafa] border border-black/8 px-4 py-3">
              <strong>Small change task:</strong> {report.challengeChangePrompt}
            </p>
            {challengeCommitMsg && (
              <p className="text-[12.5px] font-medium text-[#166534]">{challengeCommitMsg}</p>
            )}

            <div className="space-y-4">
              {report.challengeQuestions.map((q, idx) => (
                <div key={q.id} className="space-y-1.5">
                  <p className="text-[13.5px] font-medium text-[#111111]">
                    Q{idx + 1}. {q.prompt}
                  </p>
                  <textarea
                    rows={2}
                    value={challengeAnswers[q.id] ?? ''}
                    onChange={(e) =>
                      setChallengeAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder="Candidate response (a human reviewer judges accuracy)…"
                    className="w-full rounded-2xl border border-black/15 bg-[#fafafa] px-4 py-2.5 text-[13px] text-[#111111]"
                  />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Resume Upload (PDF/DOCX, PII redacted) right inside Without Rings */}
      <ResumeQuickUpload />

      {/* Safe Project ZIP Upload, Winnowing Copy Detection & Resume Claim Mapping */}
      <ProjectZipAndClaimsPanel />

      {/* Mandatory honest LIMITS box always shown on the page */}
      <section className="rounded-[24px] border border-black/12 bg-[#f3f2ee] p-6 space-y-2.5">
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#b43600] flex items-center gap-1.5 font-medium">
          <ShieldAlert size={14} /> Limits of GitHub-only verification
        </p>
        <ul className="space-y-1.5 text-[13.5px] text-[#333] list-disc pl-5">
          <li>Commit dates and messages can be faked.</li>
          <li>Copy checks cover only compared sources.</li>
          <li>This does not prove who typed the code.</li>
          <li>Name and college stay hidden throughout this workflow.</li>
        </ul>
      </section>
    </div>
  )
}
