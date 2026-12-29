import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Clock, Code2, HelpCircle, Loader2, Play, Send } from 'lucide-react'

interface TaskDef {
  key: string
  skill: string
  title: string
  time_limit_seconds: number
  instructions: string
  starter_code: string
}

interface SandboxResult {
  status: 'Pass' | 'Warning' | 'Not checked'
  reason: string
  passed: number | null
  total: number | null
  cases: Array<{ case: number; passed: boolean; got?: unknown; expected?: unknown; error?: string }>
}

interface ExplainQuestion {
  id: string
  source: string
  file: string
  prompt: string
}

function getUserId(): string {
  try {
    return localStorage.getItem('sp_user_id') || 'usr-local'
  } catch {
    return 'usr-local'
  }
}

export function LiveChallengeTab() {
  const userId = getUserId()
  const [tasks, setTasks] = useState<TaskDef[]>([])
  const [selectedKey, setSelectedKey] = useState('python')
  const [challengeId, setChallengeId] = useState<string | null>(null)
  const [activeTask, setActiveTask] = useState<TaskDef | null>(null)
  const [code, setCode] = useState('')
  const [secondsLeft, setSecondsLeft] = useState(600)
  const [eventCount, setEventCount] = useState(0)
  const [pasteCount, setPasteCount] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{
    sandbox: SandboxResult
    review_id: string | null
    telemetry: { total_events: number; paste_count: number; large_paste_count: number }
  } | null>(null)

  const [questions, setQuestions] = useState<ExplainQuestion[]>([])
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const editTimerRef = useRef<number | null>(null)

  useEffect(() => {
    void fetch('/api/challenge/tasks')
      .then((r) => r.json())
      .then((d: { tasks: TaskDef[] }) => setTasks(d.tasks ?? []))
      .catch(() => setError('Backend offline — start FastAPI server on port 8000.'))

    void fetch(`/api/explain-questions?user_id=${encodeURIComponent(userId)}`)
      .then((r) => r.json())
      .then((d: { questions: ExplainQuestion[] }) => setQuestions(d.questions ?? []))
      .catch(() => {})
  }, [userId])

  useEffect(() => {
    if (!challengeId || result || secondsLeft <= 0) return
    const id = window.setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000)
    return () => window.clearInterval(id)
  }, [challengeId, result, secondsLeft])

  const sendTelemetry = async (eventType: 'edit' | 'paste', charCount: number, snippetLen = 0) => {
    if (!challengeId) return
    try {
      const res = await fetch('/api/challenge/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          challenge_id: challengeId,
          event_type: eventType,
          char_count: charCount,
          snippet_len: snippetLen,
        }),
      })
      if (res.ok) {
        setEventCount((n) => n + 1)
        if (eventType === 'paste') setPasteCount((n) => n + 1)
      }
    } catch {
      // ignore transient event loss
    }
  }

  const handleStart = async () => {
    setError(null)
    setResult(null)
    try {
      const res = await fetch('/api/challenge/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, skill: selectedKey }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.detail || 'Could not start challenge.')
        return
      }
      setChallengeId(data.challenge_id)
      setActiveTask(data.task)
      setCode(data.task.starter_code)
      setSecondsLeft(data.task.time_limit_seconds)
      setEventCount(0)
      setPasteCount(0)
    } catch {
      setError('Cannot reach backend API.')
    }
  }

  const handleSubmit = async () => {
    if (!challengeId) return
    setSubmitting(true)
    setError(null)
    try {
      const formattedAnswers = questions.map((q) => ({
        question: q.prompt,
        answer: answers[q.id] ?? '',
      })).filter((a) => a.answer.trim())
      const res = await fetch('/api/challenge/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          challenge_id: challengeId,
          code,
          answers: formattedAnswers,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.detail || 'Submission failed.')
        return
      }
      setResult(data)
    } catch {
      setError('Cannot reach backend API.')
    } finally {
      setSubmitting(false)
    }
  }

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const secs = String(secondsLeft % 60).padStart(2, '0')

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6e6e6e]">
          Live Coding Challenge · Isolated Docker Sandbox (--network none)
        </p>
        <h1 className="font-display text-[30px] md:text-[38px] font-medium tracking-[-0.035em] text-[#111111] mt-1">
          Live challenge<span className="text-[#ff4800]">.</span>
        </h1>
        <p className="text-[14px] text-[#555] max-w-[64ch] mt-1">
          Server timestamps every edit &amp; paste in a SHA-256 hash chain. Tests run only inside
          an isolated Docker container with no network — never on the host server.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#d92d20]/40 bg-[#fff3f1] px-5 py-3.5 text-[13.5px] text-[#b42318] flex items-start gap-2"
        >
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {!challengeId ? (
        <section className="rounded-[24px] border border-black/12 bg-white p-6 space-y-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#6e6e6e]">
            Choose a task matching your claimed skill
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {tasks.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setSelectedKey(t.key)}
                className={`rounded-2xl border p-5 text-left transition-colors cursor-pointer ${
                  selectedKey === t.key
                    ? 'border-[#111111] bg-[#fafafa]'
                    : 'border-black/10 bg-white hover:border-black/30'
                }`}
              >
                <span className="rounded-full bg-[#ff4800]/12 px-2.5 py-0.5 font-mono text-[10.5px] font-medium text-[#b43600]">
                  {t.skill}
                </span>
                <h2 className="font-display text-[20px] font-medium text-[#111111] mt-2">
                  {t.title}
                </h2>
                <p className="text-[13px] text-[#555] mt-1">{t.instructions}</p>
              </button>
            ))}
          </div>
          <button type="button" onClick={() => void handleStart()} className="sp-pill-primary">
            <Play size={14} /> Start timed challenge
          </button>
          <p className="text-[12px] text-[#777]">
            Requires active <strong>Live coding challenge</strong> consent in My Dashboard.
          </p>
        </section>
      ) : (
        <section className="rounded-[24px] border border-black/12 bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] text-[#6e6e6e]">
                SESSION {challengeId} · {eventCount} server-timestamped events ({pasteCount} paste)
              </p>
              <h2 className="font-display text-[22px] font-medium text-[#111111]">
                {activeTask?.title}
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] px-4 py-2 font-mono text-[13px] text-white">
              <Clock size={14} className="text-[#ff4800]" />
              {mins}:{secs}
            </span>
          </div>

          <p className="rounded-xl bg-[#fafafa] border border-black/10 px-4 py-3 text-[13.5px] text-[#333]">
            {activeTask?.instructions}
          </p>

          <div className="space-y-1.5">
            <label
              htmlFor="sp-code-editor"
              className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#6e6e6e] flex items-center gap-1.5"
            >
              <Code2 size={13} /> In-browser Python editor
            </label>
            <textarea
              id="sp-code-editor"
              rows={9}
              spellCheck={false}
              value={code}
              onChange={(e) => {
                const next = e.target.value
                setCode(next)
                if (editTimerRef.current) window.clearTimeout(editTimerRef.current)
                editTimerRef.current = window.setTimeout(() => {
                  void sendTelemetry('edit', next.length)
                }, 400)
              }}
              onPaste={(e) => {
                const pasted = e.clipboardData?.getData('text') || ''
                void sendTelemetry('paste', code.length + pasted.length, pasted.length)
              }}
              className="w-full rounded-2xl border border-black/20 bg-[#111111] text-[#f5f5f2] font-mono text-[13px] p-4 leading-relaxed"
            />
          </div>

          {questions.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-black/10">
              <p className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#ff4800]">
                Explain your code (from your stored GitHub / ZIP files)
              </p>
              {questions.map((q, idx) => (
                <div key={q.id} className="space-y-1">
                  <p className="text-[13px] font-medium text-[#111111]">
                    Q{idx + 1}. {q.prompt}
                  </p>
                  <textarea
                    rows={2}
                    value={answers[q.id] ?? ''}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder="Your explanation (judged by a human reviewer)…"
                    className="w-full rounded-xl border border-black/15 bg-[#fafafa] px-3.5 py-2 text-[12.5px]"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit()}
              className="sp-pill-primary"
            >
              {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              {submitting ? 'Running sandbox…' : 'Submit to isolated sandbox'}
            </button>
          </div>

          {result && (
            <div
              className={`rounded-2xl border p-5 space-y-2 ${
                result.sandbox.status === 'Pass'
                  ? 'bg-[#15803d]/8 border-[#15803d]/35'
                  : result.sandbox.status === 'Warning'
                    ? 'bg-[#fff8ec] border-[#d97706]/45'
                    : 'bg-[#f4f4f1] border-black/15'
              }`}
            >
              <p className="inline-flex items-center gap-2 font-medium text-[#111111]">
                {result.sandbox.status === 'Pass' ? (
                  <CheckCircle2 size={16} className="text-[#166534]" />
                ) : result.sandbox.status === 'Warning' ? (
                  <AlertTriangle size={16} className="text-[#b45309]" />
                ) : (
                  <HelpCircle size={16} className="text-[#555]" />
                )}
                Sandbox status: {result.sandbox.status}
              </p>
              <p className="text-[13px] text-[#444]">{result.sandbox.reason}</p>
              <p className="font-mono text-[11.5px] text-[#666]">
                Telemetry: {result.telemetry.total_events} events · {result.telemetry.paste_count}{' '}
                paste(s) · {result.telemetry.large_paste_count} large paste(s)
                {result.review_id ? ` · Queued for review (${result.review_id})` : ''}
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
