// Real client-side GitHub REST API analyzer for "Without Rings" verification.
// No API keys in frontend code. Strictly caches responses, samples commit details,
// handles rate limits / private repos / invalid URLs, and never invents results.

export type CheckVerdict = 'Pass' | 'Warning' | 'Not checked'

export interface EvidenceLink {
  label: string
  url: string
}

export interface GithubCheckResult {
  id:
    | 'ownership'
    | 'history'
    | 'messages'
    | 'growth'
    | 'copying'
    | 'works'
    | 'collaboration'
    | 'challenge'
  title: string
  verdict: CheckVerdict
  explanation: string
  metrics?: string[]
  links: EvidenceLink[]
}

export interface GithubCommitPoint {
  sha: string
  shortSha: string
  date: string
  authorLogin: string
  message: string
  url: string
  verified: boolean
  additions?: number
  deletions?: number
  filesChanged?: string[]
}

export interface ChallengeQuestion {
  id: string
  prompt: string
  referencePath: string
}

export interface GithubAnalysisReport {
  owner: string
  repo: string
  repoUrl: string
  username: string
  analyzedAt: string
  fromCache: boolean
  defaultBranch: string
  isFork: boolean
  parentUrl?: string
  ownershipCode: string
  overallVerdict: 'Strong evidence' | 'Needs human review' | 'Suspicious'
  summaryLine: string
  checks: GithubCheckResult[]
  commits: GithubCommitPoint[]
  sampledCommitCount: number
  apiCallsMade: number
  rateLimitRemaining: string | null
  challengeQuestions: ChallengeQuestion[]
  challengeChangePrompt: string
}

export class GithubApiError extends Error {
  kind: 'invalid_url' | 'not_found' | 'rate_limit' | 'network' | 'unknown'
  constructor(
    kind: GithubApiError['kind'],
    message: string,
  ) {
    super(message)
    this.kind = kind
  }
}

const CACHE_PREFIX = 'sp_gh_cache_v1_'
const CACHE_TTL_MS = 1000 * 60 * 30 // 30 minutes
const MAX_DETAIL_SAMPLES = 8

// Ignore libraries, lockfiles, generated artifacts, and common starter/boilerplate files
const IGNORE_PATTERNS = [
  /^node_modules\//i,
  /^dist\//i,
  /^build\//i,
  /^\.next\//i,
  /^vendor\//i,
  /^__pycache__\//i,
  /\.min\.(js|css)$/i,
  /\.lock$/i,
  /^package-lock\.json$/i,
  /^pnpm-lock\.yaml$/i,
  /^yarn\.lock$/i,
  /^poetry\.lock$/i,
  /^license/i,
  /^\.gitignore$/i,
  /^\.editorconfig$/i,
  /^\.eslintrc/i,
  /^\.prettierrc/i,
  /^tsconfig\.json$/i,
  /\.(png|jpg|jpeg|gif|svg|ico|webp|woff2?|ttf|pdf|zip)$/i,
]

function isIgnoredFile(path: string): boolean {
  return IGNORE_PATTERNS.some((re) => re.test(path))
}

export function parseGithubUrl(input: string): { owner: string; repo: string } | null {
  const cleaned = input.trim().replace(/\.git$/i, '').replace(/\/+$/, '')
  const match = cleaned.match(/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/i)
  if (match) {
    return { owner: match[1], repo: match[2] }
  }
  const shortMatch = cleaned.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/)
  if (shortMatch) {
    return { owner: shortMatch[1], repo: shortMatch[2] }
  }
  return null
}

function makeOwnershipCode(owner: string, repo: string): string {
  const storageKey = `sp_own_code_${owner}/${repo}`.toLowerCase()
  try {
    const existing = localStorage.getItem(storageKey)
    if (existing) return existing
  } catch {
    // ignore storage errors
  }
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase()
  const code = `SKILLPROOF-${rand}`
  try {
    localStorage.setItem(storageKey, code)
  } catch {
    // ignore
  }
  return code
}

function getCacheKey(repoUrl: string, username: string, refs: string[]): string {
  return `${CACHE_PREFIX}${repoUrl.toLowerCase()}|${username.toLowerCase()}|${refs.join(',').toLowerCase()}`
}

export function clearGithubCache() {
  try {
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith(CACHE_PREFIX)) localStorage.removeItem(k)
    })
  } catch {
    // ignore
  }
}

async function ghFetchJson<T>(
  url: string,
  stats: { calls: number; remaining: string | null },
): Promise<{ ok: true; data: T } | { ok: false; status: number; message: string; resetAt?: string }> {
  stats.calls += 1
  const res = await fetch(url, {
    headers: { Accept: 'application/vnd.github+json' },
  })
  const rem = res.headers.get('x-ratelimit-remaining')
  if (rem !== null) stats.remaining = rem
  const reset = res.headers.get('x-ratelimit-reset')

  if (res.ok) {
    return { ok: true, data: (await res.json()) as T }
  }

  if (res.status === 403 && rem === '0') {
    const resetStr = reset ? new Date(Number(reset) * 1000).toLocaleTimeString() : 'shortly'
    return {
      ok: false,
      status: 403,
      resetAt: resetStr,
      message: `GitHub API rate limit reached (60 requests/hour without a key). Resets around ${resetStr}.`,
    }
  }

  if (res.status === 404) {
    return {
      ok: false,
      status: 404,
      message: 'Repository not found or it is private. Public GitHub repositories only.',
    }
  }

  return {
    ok: false,
    status: res.status,
    message: `GitHub API returned HTTP ${res.status}.`,
  }
}

function isVagueMessage(msg: string): boolean {
  const clean = msg.split('\n')[0].trim().toLowerCase()
  if (clean.length <= 4) return true
  return /^(fix|fixed|update|updated|wip|test|changes|stuff|misc|commit|initial commit|temp|\.+|ok|done|asdf|minor|patch)$/i.test(
    clean,
  )
}

function buildQuestions(
  sampledCommits: GithubCommitPoint[],
  treePaths: string[],
  repoName: string,
): { questions: ChallengeQuestion[]; changePrompt: string } {
  const codeFiles = treePaths.filter(
    (p) => !isIgnoredFile(p) && /\.(ts|tsx|js|jsx|py|go|rs|java|cpp|c|rb|php)$/i.test(p),
  )
  const mainFile = codeFiles[0] ?? treePaths.find((p) => !isIgnoredFile(p)) ?? 'README.md'
  const secondFile = codeFiles[1] ?? sampledCommits[0]?.filesChanged?.[0] ?? mainFile
  const recentCommit = sampledCommits[0]

  return {
    questions: [
      {
        id: 'q1',
        referencePath: mainFile,
        prompt: `Walk through the core responsibility of "${mainFile}" in ${repoName}. What breaks if its main check or export is removed?`,
      },
      {
        id: 'q2',
        referencePath: secondFile,
        prompt: `In "${secondFile}", explain one edge case or trade-off you handled and why you chose that approach over a simpler one.`,
      },
      {
        id: 'q3',
        referencePath: recentCommit?.shortSha ?? mainFile,
        prompt: recentCommit
          ? `Explain the change made in commit ${recentCommit.shortSha} ("${recentCommit.message.split('\n')[0].slice(0, 60)}") without opening the diff first.`
          : `Describe how you tested your latest change before pushing it to the repository.`,
      },
    ],
    changePrompt: `Within 10 minutes, push one tiny commit adding a single clear comment or edge-case check in "${mainFile}" (include "sp-check" in the commit message).`,
  }
}

export async function verifyOwnershipCode(
  owner: string,
  repo: string,
  defaultBranch: string,
  code: string,
): Promise<{ found: boolean; url?: string; error?: string }> {
  const candidates = ['.skillproof-verify', 'README.md']
  for (const path of candidates) {
    try {
      const res = await fetch(
        `https://raw.githubusercontent.com/${owner}/${repo}/${defaultBranch}/${path}?t=${Date.now()}`,
      )
      if (res.ok) {
        const text = await res.text()
        if (text.includes(code)) {
          return {
            found: true,
            url: `https://github.com/${owner}/${repo}/blob/${defaultBranch}/${path}`,
          }
        }
      }
    } catch {
      return { found: false, error: 'Network error while reading repository files.' }
    }
  }
  return { found: false }
}

export async function checkNewChallengeCommit(
  owner: string,
  repo: string,
  sinceIso: string,
): Promise<{ found: boolean; commitUrl?: string; message?: string; error?: string }> {
  try {
    const res = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/commits?since=${encodeURIComponent(sinceIso)}&per_page=5`,
      { headers: { Accept: 'application/vnd.github+json' } },
    )
    if (res.status === 403) {
      return { found: false, error: 'GitHub API rate limit reached. Try again after reset.' }
    }
    if (!res.ok) return { found: false, error: `GitHub API returned HTTP ${res.status}.` }
    const data = (await res.json()) as Array<{
      html_url: string
      commit: { message: string }
    }>
    if (data.length > 0) {
      return {
        found: true,
        commitUrl: data[0].html_url,
        message: data[0].commit.message.split('\n')[0],
      }
    }
    return { found: false }
  } catch {
    return { found: false, error: 'Could not reach GitHub API.' }
  }
}

export async function analyzeGithubRepo(
  repoUrlInput: string,
  usernameInput: string,
  referenceUrls: string[],
  options?: { forceFresh?: boolean },
): Promise<GithubAnalysisReport> {
  const parsed = parseGithubUrl(repoUrlInput)
  if (!parsed) {
    throw new GithubApiError(
      'invalid_url',
      'Please enter a valid public GitHub URL like https://github.com/owner/repo.',
    )
  }
  const username = usernameInput.trim().replace(/^@/, '')
  if (!username) {
    throw new GithubApiError('invalid_url', 'Please enter the GitHub username to check.')
  }

  const cleanRefs = referenceUrls
    .map((u) => u.trim())
    .filter(Boolean)
    .slice(0, 3)

  const repoUrl = `https://github.com/${parsed.owner}/${parsed.repo}`
  const cacheKey = getCacheKey(repoUrl, username, cleanRefs)

  if (!options?.forceFresh) {
    try {
      const raw = localStorage.getItem(cacheKey)
      if (raw) {
        const saved = JSON.parse(raw) as { savedAt: number; report: GithubAnalysisReport }
        if (Date.now() - saved.savedAt < CACHE_TTL_MS) {
          return { ...saved.report, fromCache: true }
        }
      }
    } catch {
      // ignore corrupted cache
    }
  }

  const stats = { calls: 0, remaining: null as string | null }
  const base = `https://api.github.com/repos/${parsed.owner}/${parsed.repo}`

  // 1. Repository metadata
  const repoRes = await ghFetchJson<{
    default_branch: string
    fork: boolean
    private: boolean
    parent?: { html_url: string; full_name: string }
    html_url: string
    description: string | null
    size: number
  }>(base, stats)

  if (!repoRes.ok) {
    if (repoRes.status === 403) throw new GithubApiError('rate_limit', repoRes.message)
    if (repoRes.status === 404) throw new GithubApiError('not_found', repoRes.message)
    throw new GithubApiError('unknown', repoRes.message)
  }

  const repoData = repoRes.data
  const defaultBranch = repoData.default_branch || 'main'
  const ownershipCode = makeOwnershipCode(parsed.owner, parsed.repo)

  // 2. Commits list (up to 30 recent commits)
  const commitsRes = await ghFetchJson<
    Array<{
      sha: string
      html_url: string
      author: { login: string } | null
      commit: {
        message: string
        author: { name: string; date: string }
        verification?: { verified?: boolean }
      }
    }>
  >(`${base}/commits?per_page=30`, stats)

  const rawCommits = commitsRes.ok ? commitsRes.data : []
  const commits: GithubCommitPoint[] = rawCommits.map((c) => ({
    sha: c.sha,
    shortSha: c.sha.slice(0, 7),
    date: c.commit.author.date,
    authorLogin: c.author?.login ?? c.commit.author.name ?? 'unknown',
    message: c.commit.message,
    url: c.html_url,
    verified: Boolean(c.commit.verification?.verified),
  }))

  // 3. Sample detailed commit stats (capped at MAX_DETAIL_SAMPLES to respect rate limits)
  const detailTargets = commits.slice(0, MAX_DETAIL_SAMPLES)
  for (const cm of detailTargets) {
    const det = await ghFetchJson<{
      stats?: { additions: number; deletions: number }
      files?: Array<{ filename: string }>
    }>(`${base}/commits/${cm.sha}`, stats)
    if (det.ok) {
      cm.additions = det.data.stats?.additions ?? 0
      cm.deletions = det.data.stats?.deletions ?? 0
      cm.filesChanged = (det.data.files ?? []).map((f) => f.filename)
    } else if (det.status === 403) {
      break // stop sampling gracefully on rate limit
    }
  }

  // 4. Tree + README + CI runs + PRs/Issues (best effort, never invent on failure!)
  const [treeRes, readmeRes, runsRes, pullsRes, issuesRes] = await Promise.all([
    ghFetchJson<{ tree?: Array<{ path: string; type: string; sha: string }> }>(
      `${base}/git/trees/${defaultBranch}?recursive=1`,
      stats,
    ),
    ghFetchJson<{ content?: string; html_url?: string }>(`${base}/readme`, stats),
    ghFetchJson<{
      workflow_runs?: Array<{ conclusion: string | null; name: string; html_url: string }>
    }>(`${base}/actions/runs?per_page=5`, stats),
    ghFetchJson<Array<{ html_url: string; title: string; state: string }>>(
      `${base}/pulls?state=all&per_page=15`,
      stats,
    ),
    ghFetchJson<Array<{ html_url: string; title: string; pull_request?: unknown }>>(
      `${base}/issues?state=all&per_page=15`,
      stats,
    ),
  ])

  const treeItems = treeRes.ok ? (treeRes.data.tree ?? []) : []
  const treePaths = treeItems.filter((i) => i.type === 'blob').map((i) => i.path)

  // Check if ownership code is already inside README
  let readmeText = ''
  if (readmeRes.ok && readmeRes.data.content) {
    try {
      readmeText = atob(readmeRes.data.content.replace(/\n/g, ''))
    } catch {
      readmeText = ''
    }
  }
  const hasOwnershipToken = readmeText.includes(ownershipCode)

  // ── CHECK 1: OWNERSHIP ──
  const ownershipCheck: GithubCheckResult = hasOwnershipToken
    ? {
        id: 'ownership',
        title: '1. Ownership',
        verdict: 'Pass',
        explanation: `Found one-time code ${ownershipCode} inside the repository README.`,
        links: [{ label: 'README.md', url: readmeRes.ok && readmeRes.data.html_url ? readmeRes.data.html_url : repoUrl }],
      }
    : {
        id: 'ownership',
        title: '1. Ownership',
        verdict: 'Not checked',
        explanation: `Add one-time code ${ownershipCode} to README.md or .skillproof-verify, then click "Verify control".`,
        metrics: [`Code: ${ownershipCode}`],
        links: [{ label: 'Open repository', url: repoUrl }],
      }

  // ── CHECK 2: HISTORY ──
  let historyCheck: GithubCheckResult
  if (!commitsRes.ok || commits.length === 0) {
    historyCheck = {
      id: 'history',
      title: '2. Commit history',
      verdict: 'Not checked',
      explanation: commitsRes.ok
        ? 'No commits returned for this repository.'
        : commitsRes.message,
      links: [{ label: 'Commits page', url: `${repoUrl}/commits` }],
    }
  } else {
    const lowerUser = username.toLowerCase()
    const userCommits = commits.filter(
      (c) => c.authorLogin.toLowerCase() === lowerUser,
    )
    const sharePct = Math.round((userCommits.length / commits.length) * 100)

    const timestamps = commits
      .map((c) => new Date(c.date).getTime())
      .filter((n) => !Number.isNaN(n))
      .sort((a, b) => a - b)

    const gapsHrs: number[] = []
    for (let i = 1; i < timestamps.length; i++) {
      gapsHrs.push((timestamps[i] - timestamps[i - 1]) / (1000 * 60 * 60))
    }
    const burstCount = gapsHrs.filter((g) => g < 0.08).length // <5 min apart
    const spanDays =
      timestamps.length >= 2
        ? Math.max(1, Math.round((timestamps[timestamps.length - 1] - timestamps[0]) / (1000 * 60 * 60 * 24)))
        : 0

    const isWarning = sharePct < 20 || burstCount >= Math.max(4, Math.floor(commits.length * 0.45))
    historyCheck = {
      id: 'history',
      title: '2. Commit history',
      verdict: isWarning ? 'Warning' : 'Pass',
      explanation: isWarning
        ? `User "${username}" authored ${sharePct}% of recent commits (${userCommits.length}/${commits.length}) with ${burstCount} tight burst gap(s) (<5m). Review whether work was shared or pushed in one burst.`
        : `Found ${commits.length} recent commits across ${spanDays} day(s); "${username}" authored ${sharePct}% (${userCommits.length}/${commits.length}) with steady pacing.`,
      metrics: [
        `${userCommits.length}/${commits.length} by ${username} (${sharePct}%)`,
        `${spanDays}d span`,
        `${burstCount} burst gap(s)`,
      ],
      links: [{ label: 'View commits', url: `${repoUrl}/commits` }],
    }
  }

  // ── CHECK 3: COMMIT MESSAGES ──
  let messagesCheck: GithubCheckResult
  if (commits.length === 0) {
    messagesCheck = {
      id: 'messages',
      title: '3. Commit messages',
      verdict: 'Not checked',
      explanation: 'No commits available to inspect commit messages.',
      links: [],
    }
  } else {
    const vague = commits.filter((c) => isVagueMessage(c.message))
    const lowerMsgs = commits.map((c) => c.message.split('\n')[0].trim().toLowerCase())
    const uniqueCount = new Set(lowerMsgs).size
    const repeated = commits.length - uniqueCount
    const vagueRatio = vague.length / commits.length
    const isWarn = vagueRatio >= 0.4 || repeated >= Math.max(3, Math.floor(commits.length * 0.35))

    messagesCheck = {
      id: 'messages',
      title: '3. Commit messages',
      verdict: isWarn ? 'Warning' : 'Pass',
      explanation: isWarn
        ? `${vague.length} vague message(s) and ${repeated} repeated message(s) found across ${commits.length} commits. Messages give limited context about what changed.`
        : `Most commit messages are descriptive (${vague.length} vague, ${repeated} repeated out of ${commits.length}).`,
      metrics: [`${vague.length} vague`, `${repeated} repeated`, `${uniqueCount} unique`],
      links: commits.slice(0, 3).map((c) => ({
        label: `${c.shortSha}: ${c.message.split('\n')[0].slice(0, 26)}`,
        url: c.url,
      })),
    }
  }

  // ── CHECK 4: CODE GROWTH ──
  const detailed = commits.filter((c) => c.additions !== undefined)
  let growthCheck: GithubCheckResult
  if (detailed.length === 0) {
    growthCheck = {
      id: 'growth',
      title: '4. Code growth',
      verdict: 'Not checked',
      explanation: 'Detailed commit diffs could not be fetched (rate limit or empty repo).',
      links: [],
    }
  } else {
    const totalAdded = detailed.reduce((sum, c) => sum + (c.additions ?? 0), 0)
    const largest = detailed.reduce(
      (max, c) => ((c.additions ?? 0) > (max.additions ?? 0) ? c : max),
      detailed[0],
    )
    const largestShare = totalAdded > 0 ? Math.round(((largest.additions ?? 0) / totalAdded) * 100) : 0
    const oneHugeUpload = totalAdded >= 400 && largestShare >= 85 && detailed.length >= 2

    growthCheck = {
      id: 'growth',
      title: '4. Code growth',
      verdict: oneHugeUpload ? 'Warning' : 'Pass',
      explanation: oneHugeUpload
        ? `Commit ${largest.shortSha} accounts for ${largestShare}% of sampled additions (+${largest.additions}). That resembles a large bulk upload rather than gradual edits.`
        : `Sampled ${detailed.length} commits show ${totalAdded} added line(s) across iterative edits (largest commit: ${largestShare}%).`,
      metrics: [`${detailed.length} sampled`, `+${totalAdded} lines`, `largest ${largestShare}%`],
      links: [{ label: `Largest commit ${largest.shortSha}`, url: largest.url }],
    }
  }

  // ── CHECK 5: COPYING (fork status + blob hash comparison vs reference repos) ──
  let copyMatches = 0
  let comparedSources = 0
  const matchedExamples: string[] = []
  const copyLinks: EvidenceLink[] = []

  if (repoData.fork) {
    copyLinks.push({
      label: repoData.parent ? `Forked from ${repoData.parent.full_name}` : 'Repository is a fork',
      url: repoData.parent?.html_url ?? repoUrl,
    })
  }

  const ourRelevantBlobs = treeItems.filter((i) => i.type === 'blob' && !isIgnoredFile(i.path))
  const ourHashMap = new Map<string, string>()
  for (const b of ourRelevantBlobs) ourHashMap.set(b.sha, b.path)

  for (const refUrl of cleanRefs) {
    const refParsed = parseGithubUrl(refUrl)
    if (!refParsed) continue
    const refTree = await ghFetchJson<{
      tree?: Array<{ path: string; type: string; sha: string }>
    }>(
      `https://api.github.com/repos/${refParsed.owner}/${refParsed.repo}/git/trees/HEAD?recursive=1`,
      stats,
    )
    if (refTree.ok && refTree.data.tree) {
      comparedSources += 1
      copyLinks.push({
        label: `Compared: ${refParsed.owner}/${refParsed.repo}`,
        url: `https://github.com/${refParsed.owner}/${refParsed.repo}`,
      })
      for (const item of refTree.data.tree) {
        if (item.type === 'blob' && !isIgnoredFile(item.path) && ourHashMap.has(item.sha)) {
          copyMatches += 1
          if (matchedExamples.length < 3) matchedExamples.push(item.path)
        }
      }
    }
  }

  let copyingCheck: GithubCheckResult
  if (repoData.fork) {
    copyingCheck = {
      id: 'copying',
      title: '5. Copying & fork check',
      verdict: 'Warning',
      explanation: `This repository is marked as a fork on GitHub${copyMatches > 0 ? ` and shares ${copyMatches} identical source file hash(es) with reference repo(s)` : ''}. Verify what the user actually authored.`,
      metrics: ['Fork: Yes', `${comparedSources} ref repo(s) compared`, `${copyMatches} exact hash match(es)`],
      links: copyLinks,
    }
  } else if (comparedSources === 0) {
    copyingCheck = {
      id: 'copying',
      title: '5. Copying & fork check',
      verdict: 'Not checked',
      explanation:
        'Not a fork, but no reference repos were compared. Add reference repo URLs above to compare identical source file hashes (libraries and lockfiles are ignored).',
      metrics: ['Fork: No', '0 ref repos compared'],
      links: [{ label: 'Repository network', url: `${repoUrl}/network/members` }],
    }
  } else {
    const isWarn = copyMatches >= 2
    copyingCheck = {
      id: 'copying',
      title: '5. Copying & fork check',
      verdict: isWarn ? 'Warning' : 'Pass',
      explanation: isWarn
        ? `Found ${copyMatches} identical source file hash(es) vs ${comparedSources} reference repo(s) after ignoring libraries/generated files (${matchedExamples.join(', ')}).`
        : `Compared ${ourRelevantBlobs.length} non-library source files against ${comparedSources} reference repo(s): ${copyMatches} exact hash match(es).`,
      metrics: [`${comparedSources} ref repo(s)`, `${copyMatches} exact matches`],
      links: copyLinks,
    }
  }

  // ── CHECK 6: DOES IT WORK (CI, tests, README) ──
  const testFiles = treePaths.filter((p) =>
    /(^|\/)(test|tests|__tests__)\/|\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs|py)$|(^|\/)test(_.*)?\.(js|ts|mjs|cjs|py)$/i.test(p),
  )
  const hasReadme = readmeRes.ok && readmeText.length >= 60
  const ciRuns = runsRes.ok ? (runsRes.data.workflow_runs ?? []) : []
  const latestRun = ciRuns[0]
  const ciPassed = latestRun?.conclusion === 'success'

  let worksCheck: GithubCheckResult
  if (!treeRes.ok && !runsRes.ok && !readmeRes.ok) {
    worksCheck = {
      id: 'works',
      title: '6. Does it work',
      verdict: 'Not checked',
      explanation: 'Could not read repository tree, README, or Actions runs.',
      links: [],
    }
  } else {
    const signals = [hasReadme, testFiles.length > 0, ciPassed].filter(Boolean).length
    const workLinks: EvidenceLink[] = []
    if (latestRun) workLinks.push({ label: `CI: ${latestRun.name} (${latestRun.conclusion ?? 'running'})`, url: latestRun.html_url })
    if (readmeRes.ok && readmeRes.data.html_url) workLinks.push({ label: 'README.md', url: readmeRes.data.html_url })
    if (testFiles[0]) workLinks.push({ label: testFiles[0], url: `${repoUrl}/blob/${defaultBranch}/${testFiles[0]}` })

    worksCheck = {
      id: 'works',
      title: '6. Does it work',
      verdict: signals >= 2 ? 'Pass' : signals === 1 ? 'Warning' : 'Warning',
      explanation:
        signals >= 2
          ? `Found ${testFiles.length} test file(s), ${hasReadme ? 'a README' : 'no README'}, and ${latestRun ? `latest CI run concluded "${latestRun.conclusion ?? 'pending'}"` : 'no CI runs'}.`
          : `Limited runnable evidence: ${testFiles.length} test file(s), ${hasReadme ? 'README present' : 'no/short README'}, ${latestRun ? `CI: ${latestRun.conclusion}` : 'no CI workflows found'}.`,
      metrics: [
        `${testFiles.length} test file(s)`,
        hasReadme ? 'README: Yes' : 'README: Missing/short',
        latestRun ? `CI: ${latestRun.conclusion ?? 'pending'}` : 'CI: None',
      ],
      links: workLinks,
    }
  }

  // ── CHECK 7: COLLABORATION (PRs, issues, signed commits) ──
  const signedCommits = commits.filter((c) => c.verified).length
  const prs = pullsRes.ok ? pullsRes.data : []
  const pureIssues = issuesRes.ok ? issuesRes.data.filter((i) => !i.pull_request) : []

  let collabCheck: GithubCheckResult
  if (!pullsRes.ok && !issuesRes.ok && commits.length === 0) {
    collabCheck = {
      id: 'collaboration',
      title: '7. Collaboration & signing',
      verdict: 'Not checked',
      explanation: 'Could not read pull requests, issues, or commit signatures.',
      links: [],
    }
  } else {
    const hasCollab = prs.length > 0 || pureIssues.length > 0 || signedCommits > 0
    collabCheck = {
      id: 'collaboration',
      title: '7. Collaboration & signing',
      verdict: hasCollab ? 'Pass' : 'Not checked',
      explanation: hasCollab
        ? `Observed ${prs.length} PR(s), ${pureIssues.length} issue(s), and ${signedCommits}/${commits.length} GitHub-verified signed commit(s). Solo repos often have fewer PRs, so absence is never treated as cheating.`
        : 'Solo project with no PRs, issues, or signed commits in the recent sample.',
      metrics: [
        `${prs.length} PR(s)`,
        `${pureIssues.length} issue(s)`,
        `${signedCommits}/${commits.length} signed`,
      ],
      links: [
        { label: 'Pull requests', url: `${repoUrl}/pulls` },
        { label: 'Issues', url: `${repoUrl}/issues` },
      ],
    }
  }

  // ── CHECK 8: UNDERSTANDING CHALLENGE ──
  const { questions, changePrompt } = buildQuestions(detailTargets, treePaths, parsed.repo)
  const challengeCheck: GithubCheckResult = {
    id: 'challenge',
    title: '8. Understanding challenge',
    verdict: 'Not checked',
    explanation:
      'Complete the 3 code questions and optional 10-minute small change below. A human reviewer judges the answers.',
    metrics: ['3 questions ready', '10-min change timer'],
    links: [],
  }

  const checks: GithubCheckResult[] = [
    ownershipCheck,
    historyCheck,
    messagesCheck,
    growthCheck,
    copyingCheck,
    worksCheck,
    collabCheck,
    challengeCheck,
  ]

  // Overall honest verdict (never labels someone a cheater from a single signal!)
  const warningCount = checks.filter((c) => c.verdict === 'Warning').length
  const passCount = checks.filter((c) => c.verdict === 'Pass').length

  const overallVerdict: GithubAnalysisReport['overallVerdict'] =
    warningCount >= 3
      ? 'Suspicious'
      : warningCount >= 1
        ? 'Needs human review'
        : passCount >= 3
          ? 'Strong evidence'
          : 'Needs human review'

  const summaryLine =
    overallVerdict === 'Strong evidence'
      ? `${passCount} checks passed with zero warnings across the sampled public GitHub signals.`
      : overallVerdict === 'Needs human review'
        ? `${warningCount} warning(s) and ${passCount} pass(es). One signal never proves cheating — route to a human reviewer.`
        : `${warningCount} independent checks raised warnings. Send to the Reviewer Queue for careful human inspection.`

  const report: GithubAnalysisReport = {
    owner: parsed.owner,
    repo: parsed.repo,
    repoUrl,
    username,
    analyzedAt: new Date().toISOString(),
    fromCache: false,
    defaultBranch,
    isFork: repoData.fork,
    parentUrl: repoData.parent?.html_url,
    ownershipCode,
    overallVerdict,
    summaryLine,
    checks,
    commits,
    sampledCommitCount: detailed.length,
    apiCallsMade: stats.calls,
    rateLimitRemaining: stats.remaining,
    challengeQuestions: questions,
    challengeChangePrompt: changePrompt,
  }

  try {
    localStorage.setItem(cacheKey, JSON.stringify({ savedAt: Date.now(), report }))
  } catch {
    // ignore storage quota errors
  }

  return report
}
