import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  FileCheck2,
  ListChecks,
  Loader2,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react'
import {
  ensureAudio,
  playAmber,
  playApprove,
  playClick,
  playError,
  playStamp,
  playSuccess,
  playTick,
} from '../lib/sound'

const DURATION = 24

type SceneKey = 'consent' | 'timeline' | 'checks' | 'review' | 'sign' | 'verify'

interface Chapter {
  id: string
  label: string
  start: number
  end: number
  caption: string
  scene: SceneKey
}

const CHAPTERS: Chapter[] = [
  {
    id: 'consent',
    label: 'Consent',
    start: 0,
    end: 4,
    caption: '01 · User consents and selects which sessions to share.',
    scene: 'consent',
  },
  {
    id: 'timeline',
    label: 'Timeline',
    start: 4,
    end: 8,
    caption: '02 · Sanitized activity timeline fills in with linked hashes.',
    scene: 'timeline',
  },
  {
    id: 'checks',
    label: 'Checks',
    start: 8,
    end: 12,
    caption: '03 · Rules run one by one — one borderline item turns amber.',
    scene: 'checks',
  },
  {
    id: 'review',
    label: 'Review',
    start: 12,
    end: 15,
    caption: '04 · Reviewer types a note and approves the borderline session.',
    scene: 'review',
  },
  {
    id: 'sign',
    label: 'Sign',
    start: 15,
    end: 18,
    caption: '05 · Ed25519 signs the card and generates a shareable QR code.',
    scene: 'sign',
  },
  {
    id: 'verify',
    label: 'Verify',
    start: 18,
    end: 21,
    caption: '06 · Employer scans and sees Genuine in under a second.',
    scene: 'verify',
  },
  {
    id: 'tamper',
    label: 'Tamper',
    start: 21,
    end: 24.01,
    caption: '07 · One word edited — highlight turns red and seal cracks open.',
    scene: 'verify',
  },
]

const SIDEBAR_ITEMS = [
  { key: 'consent', label: 'Consent', icon: Lock },
  { key: 'timeline', label: 'Timeline', icon: ListChecks },
  { key: 'checks', label: 'Checks', icon: FileCheck2 },
  { key: 'review', label: 'Review', icon: UserCheck },
  { key: 'sign', label: 'Sign & QR', icon: ShieldCheck },
  { key: 'verify', label: 'Verify', icon: CheckCircle2 },
] as const

const SCENE_ORDER: SceneKey[] = ['consent', 'timeline', 'checks', 'review', 'sign', 'verify']

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v))
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * clamp01(t)
}

// Smooth cubic ease that slows down clearly right before arrival / clicking
function easeOutQuint(t: number) {
  const c = clamp01(t)
  return 1 - Math.pow(1 - c, 3.6)
}

function quadBezier(p0: number, p1: number, p2: number, t: number) {
  const u = 1 - t
  return u * u * p0 + 2 * u * t * p1 + t * t * p2
}

// Natural variable-speed typing helper (deterministic from timeline `progress`)
function typeText(full: string, progress: number): string {
  if (progress <= 0) return ''
  if (progress >= 1) return full
  const count = Math.floor(progress * full.length)
  // Add subtle natural pause illusion on spaces/punctuation
  return full.slice(0, Math.min(full.length, Math.max(1, count)))
}

function getChapter(time: number): Chapter {
  for (const ch of CHAPTERS) {
    if (time >= ch.start && time < ch.end) return ch
  }
  return CHAPTERS[CHAPTERS.length - 1]
}

// Curved quadratic bezier cursor path with deceleration before clicks
function getCursorState(time: number): { x: number; y: number; clicking: boolean; hoverId: string } {
  const pts: { t: number; x: number; y: number; cx: number; cy: number; click?: boolean; hover: string }[] = [
    { t: 0.0, x: 56, y: 42, cx: 40, cy: 18, hover: '' },
    { t: 1.05, x: 24, y: 27, cx: 28, cy: 20, click: true, hover: 'consent-box' },
    { t: 2.15, x: 52, y: 50, cx: 32, cy: 52, click: true, hover: 'sess-1' },
    { t: 2.95, x: 52, y: 66, cx: 64, cy: 58, click: true, hover: 'sess-2' },
    { t: 4.8, x: 54, y: 36, cx: 66, cy: 30, hover: 'timeline' },
    { t: 7.1, x: 56, y: 74, cx: 40, cy: 56, hover: 'timeline' },
    { t: 10.6, x: 70, y: 73, cx: 78, cy: 52, hover: 'amber-check' },
    { t: 13.75, x: 28, y: 74, cx: 58, cy: 84, click: true, hover: 'approve-btn' },
    { t: 16.4, x: 77, y: 52, cx: 54, cy: 40, click: true, hover: 'sign-btn' },
    { t: 19.3, x: 46, y: 34, cx: 66, cy: 26, hover: 'genuine' },
    { t: 21.25, x: 64, y: 60, cx: 74, cy: 44, click: true, hover: 'edit-word' },
    { t: 23.6, x: 52, y: 36, cx: 68, cy: 50, hover: 'changed' },
  ]

  let a = pts[0]
  let b = pts[pts.length - 1]
  for (let i = 0; i < pts.length - 1; i++) {
    if (time >= pts[i].t && time <= pts[i + 1].t) {
      a = pts[i]
      b = pts[i + 1]
      break
    }
  }
  const span = Math.max(0.001, b.t - a.t)
  const t = easeOutQuint((time - a.t) / span)
  const clicking = pts.some((k) => k.click && Math.abs(time - k.t) < 0.3)
  const hoverId = Math.abs(time - b.t) < 0.55 ? b.hover : ''

  return {
    x: quadBezier(a.x, b.cx, b.x, t),
    y: quadBezier(a.y, b.cy, b.y, t),
    clicking,
    hoverId,
  }
}

// Smooth camera focus zoom strictly inside stage (no clipping!)
function getStageCamera(time: number): { scale: number; tx: number; ty: number } {
  const keyframes = [
    { t: 0.0, s: 1.0, x: 0, y: 0 },
    { t: 1.1, s: 1.045, x: 1.8, y: 2.2 },
    { t: 3.1, s: 1.03, x: 0, y: -1.4 },
    { t: 4.5, s: 1.02, x: 0, y: 1.0 },
    { t: 7.4, s: 1.04, x: 0, y: -1.5 },
    { t: 10.6, s: 1.055, x: -1.0, y: -2.0 },
    { t: 13.7, s: 1.05, x: 1.4, y: -1.8 },
    { t: 16.4, s: 1.045, x: -1.2, y: 0 },
    { t: 19.3, s: 1.035, x: 0, y: 0.8 },
    { t: 21.8, s: 1.06, x: 0, y: -0.6 },
    { t: 24.0, s: 1.035, x: 0, y: 0 },
  ]
  let a = keyframes[0]
  let b = keyframes[keyframes.length - 1]
  for (let i = 0; i < keyframes.length - 1; i++) {
    if (time >= keyframes[i].t && time <= keyframes[i + 1].t) {
      a = keyframes[i]
      b = keyframes[i + 1]
      break
    }
  }
  const t = easeOutQuint((time - a.t) / Math.max(0.001, b.t - a.t))
  return {
    scale: lerp(a.s, b.s, t),
    tx: lerp(a.x, b.x, t),
    ty: lerp(a.y, b.y, t),
  }
}

// Compute smooth sliding layer transforms for zero blank frames between scenes
function getSceneTransform(sceneKey: SceneKey, time: number): { opacity: number; x: number; visible: boolean } {
  const ranges: Record<SceneKey, [number, number]> = {
    consent: [0, 4],
    timeline: [4, 8],
    checks: [8, 12],
    review: [12, 15],
    sign: [15, 18],
    verify: [18, 24.1],
  }
  const [start, end] = ranges[sceneKey]
  const fade = 0.42

  if (sceneKey === 'consent' && time < fade) {
    return { opacity: 1, x: 0, visible: true }
  }
  if (sceneKey === 'verify' && time >= end - fade) {
    return { opacity: 1, x: 0, visible: true }
  }
  if (time < start - fade || time > end + fade) {
    return { opacity: 0, x: 0, visible: false }
  }
  if (time < start) {
    const p = easeOutQuint((time - (start - fade)) / fade)
    return { opacity: p, x: lerp(28, 0, p), visible: true }
  }
  if (time > end - fade) {
    const p = easeOutQuint((time - (end - fade)) / fade)
    return { opacity: 1 - p, x: lerp(0, -28, p), visible: true }
  }
  return { opacity: 1, x: 0, visible: true }
}

function getShakeX(time: number): number {
  const dt = time - 22.05
  if (dt < 0 || dt > 0.55) return 0
  return Math.sin(dt * 44) * 9 * (1 - dt / 0.55)
}

function formatSec(sec: number): string {
  const s = Math.floor(Math.max(0, Math.min(DURATION, sec)))
  return `00:${String(s).padStart(2, '0')}`
}

function ProgressRing({ progress, size = 34, color = '#ff4800' }: { progress: number; size?: number; color?: string }) {
  const r = (size - 5) / 2
  const c = 2 * Math.PI * r
  const offset = c * (1 - clamp01(progress))
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(17,17,17,0.12)" strokeWidth="3.2" fill="none" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={color}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        fill="none"
      />
    </svg>
  )
}

export function DemoVideo() {
  const [reduced, setReduced] = useState(false)
  const [time, setTime] = useState<number>(0)
  const [playing, setPlaying] = useState<boolean>(true)
  const [soundOn, setSoundOn] = useState<boolean>(false)
  const rafRef = useRef<number | null>(null)
  const lastRef = useRef<number | null>(null)
  const prevTimeRef = useRef<number>(0)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (mq.matches) {
      setReduced(true)
      setPlaying(false)
      setTime(19.2)
    }
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Expose seek helper strictly for visual QA inspection
  useEffect(() => {
    ;(window as unknown as { __seekDemo?: (sec: number) => void }).__seekDemo = (sec: number) => {
      setPlaying(false)
      setTime(Math.max(0, Math.min(DURATION, sec)))
    }
    return () => {
      delete (window as unknown as { __seekDemo?: (sec: number) => void }).__seekDemo
    }
  }, [])

  useEffect(() => {
    if (!playing) {
      lastRef.current = null
      return
    }
    const tick = (now: number) => {
      if (lastRef.current === null) lastRef.current = now
      const delta = (now - lastRef.current) / 1000
      lastRef.current = now
      setTime((prev) => {
        const next = prev + delta
        return next >= DURATION ? 0 : next
      })
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    }
  }, [playing])

  const chapter = useMemo(() => getChapter(time), [time])
  const cursor = useMemo(() => getCursorState(time), [time])
  const camera = useMemo(
    () => (reduced ? { scale: 1, tx: 0, ty: 0 } : getStageCamera(time)),
    [time, reduced],
  )
  const shakeX = useMemo(() => (reduced ? 0 : getShakeX(time)), [time, reduced])
  const activeSidebarIdx = SIDEBAR_ITEMS.findIndex((item) => item.key === chapter.scene)

  // Derived states driven strictly by `time` (ALWAYS populated at every second 0..24!)
  const consentChecked = time >= 1.05
  const session1Checked = time >= 2.15
  const session2Checked = time >= 2.95
  const consentLoading = time >= 3.3 && time < 4.0

  const timelineProgress = clamp01((time - 3.95) / 3.4)
  const timelineCount = Math.min(5, Math.max(1, Math.ceil(timelineProgress * 5)))

  const checksProgress = clamp01((time - 7.95) / 3.4)
  const checksDone = Math.min(4, Math.max(0, Math.floor(checksProgress * 4.4)))
  const checkLoadingIdx = checksDone < 4 && time >= 8.0 && time < 11.7 ? checksDone : -1

  const reviewNoteFull = 'Pasted open-source schema, then debugged rounding and passed 12 tests.'
  const reviewNote = typeText(reviewNoteFull, clamp01((time - 11.82) / 1.55))
  const reviewerApproved = time >= 13.75

  const signProgress = clamp01((time - 14.8) / 1.65)
  const cardSigned = time >= 16.45
  const sigPreview = typeText('ed25519: 9f4a…c82e7b11 · ok', clamp01((time - 15.1) / 1.25))

  const verifySpinning = time >= 17.95 && time < 18.42
  const editProgress = clamp01((time - 21.35) / 0.72)
  const editedWord = typeText('Senior Architect', editProgress)
  const isTampered = time >= 21.95
  const crackAmount = clamp01((time - 22.02) / 0.45)

  // Web Audio SFX triggers strictly while playing
  useEffect(() => {
    const prev = prevTimeRef.current
    prevTimeRef.current = time
    if (!soundOn || !playing) return
    if (time < prev || time - prev > 0.5) return
    const crossed = (mark: number) => prev < mark && time >= mark

    if (crossed(1.05) || crossed(2.15) || crossed(2.95) || crossed(21.25)) playClick()
    if (
      crossed(4.2) ||
      crossed(4.9) ||
      crossed(5.6) ||
      crossed(6.3) ||
      crossed(7.0) ||
      crossed(8.3) ||
      crossed(9.1) ||
      crossed(9.9)
    ) {
      playTick()
    }
    if (crossed(10.6)) playAmber()
    if (crossed(13.75)) {
      playClick()
      playApprove()
    }
    if (crossed(16.45)) playStamp()
    if (crossed(18.45)) playSuccess()
    if (crossed(22.0)) playError()
  }, [time, soundOn, playing])

  const handleToggleSound = () => {
    const next = !soundOn
    if (next) {
      ensureAudio()
      setTimeout(() => playClick(), 40)
    }
    setSoundOn(next)
  }

  return (
    <section
      id="demo-video"
      className="relative z-20 mx-auto max-w-[1140px] px-4 sm:px-6 -mt-16 md:-mt-24 pb-24"
    >
      {/* Outer dark rounded bezel */}
      <div className="rounded-[28px] md:rounded-[38px] bg-[#111111] p-3 sm:p-4 md:p-5 border border-black/80 shadow-[0_28px_80px_rgba(0,0,0,0.2)]">
        {/* App Window Chrome (stays crisp and locked — never clips!) */}
        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[20px] md:rounded-[26px] bg-[#fafafa] border border-white/10 flex flex-col">
          {/* Top Bar */}
          <div className="flex items-center justify-between px-4 md:px-5 h-10 md:h-11 border-b border-black/10 bg-[#f3f3f0] shrink-0 z-20">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#ff4800]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#c9c9c6]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#c9c9c6]" />
              <span className="ml-2 font-display text-[12px] font-medium text-[#111111]">
                SkillProof
              </span>
              <span className="hidden sm:inline text-[11px] text-[#777] font-mono">
                / {chapter.label}
              </span>
            </div>
            <span className="rounded-full bg-black/[0.06] px-2.5 py-0.5 font-mono text-[10px] text-[#444]">
              {formatSec(time)} / 00:24
            </span>
          </div>

          <div className="flex flex-1 min-h-0 overflow-hidden">
            {/* Fixed Sleek Sidebar */}
            <aside className="hidden sm:flex w-[156px] md:w-[196px] shrink-0 border-r border-black/10 bg-[#f6f6f3] p-3 md:p-4 flex-col justify-between z-20">
              <div className="space-y-1">
                <p className="px-2.5 pb-2 text-[10px] font-mono uppercase tracking-[0.08em] text-[#888]">
                  Workflow
                </p>
                {SIDEBAR_ITEMS.map((item, idx) => {
                  const Icon = item.icon
                  const active = item.key === chapter.scene
                  const completed = idx < activeSidebarIdx
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        const target = CHAPTERS.find((c) => c.scene === item.key)
                        if (target) setTime(target.start + 0.1)
                      }}
                      className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-[12px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#111111] text-white'
                          : completed
                            ? 'text-[#111111] hover:bg-black/[0.05]'
                            : 'text-[#777777] hover:bg-black/[0.04]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon
                          size={14}
                          className={
                            active
                              ? 'text-[#ff4800]'
                              : completed
                                ? 'text-[#15803d]'
                                : 'text-[#999999]'
                          }
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {completed && !active && (
                        <Check size={12} className="text-[#15803d] shrink-0" />
                      )}
                    </button>
                  )
                })}
              </div>

              <div className="rounded-xl border border-black/8 bg-white px-3 py-2 text-[10.5px] leading-snug">
                <p className="font-mono text-[#111111] font-medium">Ed25519 Demo</p>
                <p className="text-[#888]">Sample data only</p>
              </div>
            </aside>

            {/* Stage Viewport with smooth camera zoom & sliding overlapping scenes */}
            <div className="relative flex-1 bg-[#fafafa] overflow-hidden">
              <div
                className="relative h-full w-full will-change-transform"
                style={{
                  transform: `scale(${camera.scale}) translate(${camera.tx}%, ${camera.ty}%)`,
                  transformOrigin: 'center center',
                }}
              >
                {SCENE_ORDER.map((key) => {
                  const st = getSceneTransform(key, time)
                  if (!st.visible) return null

                  return (
                    <div
                      key={key}
                      className="absolute inset-0 flex items-center justify-center p-4 sm:p-6 md:p-8 pb-16"
                      style={{
                        opacity: st.opacity,
                        transform: `translateX(${st.x}px)`,
                      }}
                    >
                      {/* SCENE 1: CONSENT (0–4s) */}
                      {key === 'consent' && (
                        <div className="w-full max-w-[560px] space-y-3">
                          <div
                            className={`rounded-2xl border p-4 flex items-center gap-3.5 transition-colors ${
                              cursor.hoverId === 'consent-box'
                                ? 'bg-white border-[#ff4800]/50 ring-2 ring-[#ff4800]/12'
                                : 'bg-white border-black/12'
                            }`}
                          >
                            <span
                              className={`h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                consentChecked
                                  ? 'bg-[#111111] border-[#111111] text-white'
                                  : 'border-black/30 bg-white'
                              }`}
                            >
                              {consentChecked && <Check size={13} />}
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className="text-[13px] md:text-[14px] font-medium text-[#111111]">
                                I allow SkillProof to read selected sessions
                              </p>
                              <p className="text-[11px] text-[#666]">
                                Name &amp; college stay hidden by default
                              </p>
                            </div>
                          </div>

                          <div className="space-y-2">
                            {[
                              { id: 'sess-1', label: 'Fix JWT expiry edge case · 42m', on: session1Checked },
                              { id: 'sess-2', label: 'SQLite migration & tests · 55m', on: session2Checked },
                              { id: 'sess-3', label: 'Invoice schema refactor · 44m', on: session2Checked },
                            ].map((row) => (
                              <div
                                key={row.id}
                                className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between text-[12px] md:text-[13px] transition-colors ${
                                  row.on
                                    ? 'bg-white border-[#60a8c0]/70 text-[#111111]'
                                    : cursor.hoverId === row.id
                                      ? 'bg-white border-black/25 text-[#333]'
                                      : 'bg-[#f4f4f2] border-black/8 text-[#777]'
                                }`}
                              >
                                <span className="truncate font-medium">{row.label}</span>
                                <span
                                  className={`h-4 w-4 rounded-full flex items-center justify-center shrink-0 ${
                                    row.on ? 'bg-[#60a8c0] text-white' : 'border border-black/20'
                                  }`}
                                >
                                  {row.on && <Check size={10} />}
                                </span>
                              </div>
                            ))}
                          </div>

                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[11px] text-[#666]">
                              {consentChecked ? 'Consent recorded' : 'Waiting for approval'}
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] px-4 py-1.5 text-[11.5px] font-medium text-white">
                              {consentLoading && <Loader2 size={12} className="animate-spin" />}
                              {consentLoading ? 'Reading sessions…' : 'Continue'}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* SCENE 2: TIMELINE (4–8s) */}
                      {key === 'timeline' && (
                        <div className="w-full max-w-[560px] space-y-3">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#6e6e6e]">
                                Sanitized Session Timeline
                              </p>
                              <p className="text-[12.5px] font-medium text-[#111111]">
                                {timelineCount} of 5 events hash-linked
                              </p>
                            </div>
                            <ProgressRing progress={timelineProgress} size={34} />
                          </div>

                          <div className="relative pl-5 space-y-2">
                            <div className="absolute left-[7px] top-2 bottom-2 w-[2px] bg-black/10 rounded-full" />
                            <div
                              className="absolute left-[7px] top-2 w-[2px] bg-[#ff4800] rounded-full"
                              style={{ height: `${timelineProgress * 88}%` }}
                            />
                            {[
                              { t: '+02m', text: 'Opened api/auth.py (path stripped)', tag: 'read' },
                              { t: '+11m', text: 'Added token expiry guard clause', tag: 'edit' },
                              { t: '+19m', text: 'Ran pytest — 2 failed, 14 passed', tag: 'fail' },
                              { t: '+31m', text: 'Patched timezone offset bug', tag: 'edit' },
                              { t: '+41m', text: 'Re-ran pytest — 16 passed · linked', tag: 'pass' },
                            ].map((ev, idx) => {
                              const visible = idx < timelineCount
                              return (
                                <div
                                  key={ev.t}
                                  className={`relative rounded-xl border bg-white px-3.5 py-2 flex items-center justify-between text-[11.5px] md:text-[12.5px] transition-opacity ${
                                    visible
                                      ? 'opacity-100 border-black/12'
                                      : 'opacity-28 border-black/6'
                                  }`}
                                >
                                  <span
                                    className={`absolute -left-[18px] h-2.5 w-2.5 rounded-full border-2 border-[#fafafa] ${
                                      visible ? 'bg-[#ff4800]' : 'bg-[#c9c9c6]'
                                    }`}
                                  />
                                  <span className="truncate">
                                    <span className="font-mono text-[#6e6e6e] mr-2">{ev.t}</span>
                                    <span className="text-[#111111] font-medium">{ev.text}</span>
                                  </span>
                                  <span
                                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full shrink-0 ml-2 ${
                                      ev.tag === 'pass'
                                        ? 'bg-[#15803d]/12 text-[#166534]'
                                        : ev.tag === 'fail'
                                          ? 'bg-[#ff4800]/12 text-[#b43600]'
                                          : 'bg-black/[0.06] text-[#555]'
                                    }`}
                                  >
                                    {ev.tag}
                                  </span>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      {/* SCENE 3: CHECKS (8–12s) */}
                      {key === 'checks' && (
                        <div className="w-full max-w-[560px] space-y-2.5">
                          <div className="flex items-center justify-between pb-0.5">
                            <p className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#6e6e6e]">
                              Automated Rule Engine
                            </p>
                            <span className="font-mono text-[10.5px] text-[#111111]">
                              {Math.min(4, checksDone)} / 4 checked
                            </span>
                          </div>
                          {[
                            { label: 'Hash chain intact', status: 'pass', note: 'All event hashes match' },
                            { label: 'Timing variance natural', status: 'pass', note: 'CV 0.41 (above 0.16)' },
                            { label: 'Session padding check', status: 'pass', note: '4.8 commits / hour' },
                            { label: 'Large paste + later edits', status: 'amber', note: 'Sent to human review' },
                          ].map((chk, idx) => {
                            const done = idx < checksDone
                            const loading = idx === checkLoadingIdx
                            return (
                              <div
                                key={chk.label}
                                className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between text-[12px] md:text-[13px] transition-colors ${
                                  done && chk.status === 'amber'
                                    ? 'bg-[#fff8ec] border-[#d97706]/55'
                                    : done
                                      ? 'bg-white border-[#60a8c0]/60'
                                      : loading
                                        ? 'bg-white border-black/25'
                                        : 'bg-[#f4f4f2] border-black/8 opacity-65'
                                }`}
                              >
                                <div>
                                  <p className="font-medium text-[#111111]">{chk.label}</p>
                                  <p className="text-[10.5px] text-[#666]">{chk.note}</p>
                                </div>
                                {done && chk.status === 'amber' ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[#d97706]/15 px-2.5 py-0.5 text-[10.5px] font-medium text-[#b45309]">
                                    <AlertTriangle size={11} /> Amber
                                  </span>
                                ) : done ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[#15803d]/12 px-2.5 py-0.5 text-[10.5px] font-medium text-[#166534]">
                                    <CheckCircle2 size={11} /> Pass
                                  </span>
                                ) : loading ? (
                                  <Loader2 size={14} className="animate-spin text-[#ff4800]" />
                                ) : (
                                  <span className="text-[10.5px] text-[#888]">Queued</span>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )}

                      {/* SCENE 4: REVIEW (12–15s) */}
                      {key === 'review' && (
                        <div className="w-full max-w-[560px] rounded-2xl border border-black/12 bg-white p-5 space-y-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-mono text-[#6e6e6e]">
                              REVIEW QUEUE · rb-401
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium ${
                                reviewerApproved
                                  ? 'bg-[#15803d]/12 text-[#166534]'
                                  : 'bg-[#d97706]/15 text-[#b45309]'
                              }`}
                            >
                              {reviewerApproved ? 'Approved' : 'Needs review'}
                            </span>
                          </div>
                          <p className="text-[14px] md:text-[15.5px] font-semibold text-[#111111]">
                            Invoice schema refactor (boilerplate paste + local edits)
                          </p>
                          <div className="rounded-xl border border-black/12 bg-[#fafafa] px-3.5 py-2.5 min-h-[46px] text-[12px] text-[#333] leading-snug">
                            <span>{reviewNote}</span>
                            {!reviewerApproved && (
                              <span className="inline-block w-[1.5px] h-3.5 bg-[#ff4800] ml-0.5 align-middle animate-pulse" />
                            )}
                          </div>
                          <div className="flex items-center gap-2.5 pt-1">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[12px] font-medium transition-all ${
                                reviewerApproved
                                  ? 'bg-[#15803d] text-white'
                                  : cursor.hoverId === 'approve-btn'
                                    ? 'bg-[#2a2a2a] text-white ring-2 ring-[#ff4800]/30'
                                    : 'bg-[#111111] text-white'
                              }`}
                            >
                              <Check size={13} /> {reviewerApproved ? 'Approved' : 'Approve'}
                            </span>
                            <span className="rounded-full border border-black/15 px-4 py-1.5 text-[12px] text-[#555]">
                              Reject
                            </span>
                          </div>
                        </div>
                      )}

                      {/* SCENE 5: SIGN & QR (15–18s) */}
                      {key === 'sign' && (
                        <div className="w-full max-w-[560px] grid grid-cols-12 gap-4 items-center">
                          <div className="col-span-8 rounded-2xl border border-black/12 bg-white p-4 md:p-5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[10.5px] font-mono text-[#6e6e6e]">SP-GENUINE-2026</p>
                              <ProgressRing
                                progress={signProgress}
                                size={26}
                                color={cardSigned ? '#15803d' : '#ff4800'}
                              />
                            </div>
                            <p className="font-display text-[19px] md:text-[22px] font-medium text-[#111111]">
                              Python APIs &amp; SQL
                            </p>
                            <p className="font-mono text-[10.5px] text-[#555] truncate">
                              {sigPreview || 'preparing canonical payload…'}
                            </p>
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                                cardSigned ? 'bg-[#ff4800] text-white' : 'bg-black/8 text-[#555]'
                              }`}
                            >
                              <ShieldCheck size={12} />
                              {cardSigned ? 'Signed with Ed25519' : 'Signing payload…'}
                            </span>
                          </div>
                          <div className="col-span-4 rounded-2xl border border-black/12 bg-white p-3.5 flex flex-col items-center justify-center gap-2">
                            <div
                              className={`grid grid-cols-5 gap-0.5 transition-all duration-300 ${
                                cardSigned ? 'opacity-100 scale-100' : 'opacity-25 scale-90'
                              }`}
                            >
                              {[1,1,1,0,1, 1,0,1,1,0, 1,1,1,0,1, 0,1,0,1,1, 1,0,1,1,1].map((bit, i) => (
                                <span
                                  key={i}
                                  className={`h-2.5 w-2.5 md:h-3 md:w-3 rounded-[2px] ${
                                    bit ? 'bg-[#111111]' : 'bg-black/8'
                                  }`}
                                />
                              ))}
                            </div>
                            <span className="text-[9px] font-mono text-[#6e6e6e]">
                              {cardSigned ? 'SCAN QR' : 'WAIT…'}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* SCENE 6 & 7: VERIFY (18–21s) & TAMPER SEAL CRACK (21–24s) */}
                      {key === 'verify' && (
                        <div
                          className={`w-full max-w-[560px] rounded-2xl border p-5 md:p-6 space-y-3.5 transition-colors duration-200 ${
                            isTampered
                              ? 'bg-[#fff3f1] border-[#d92d20]/55'
                              : 'bg-white border-[#15803d]/40'
                          }`}
                          style={{ transform: `translateX(${shakeX}px)` }}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              {/* Animated Seal that cracks open when Changed! */}
                              <svg width="42" height="42" viewBox="0 0 48 48" fill="none" className="shrink-0">
                                {/* Left half of seal */}
                                <g
                                  style={{
                                    transform: `translate(${-crackAmount * 4.5}px, ${crackAmount * 1.5}px) rotate(${-crackAmount * 12}deg)`,
                                    transformOrigin: '24px 24px',
                                  }}
                                >
                                  <path
                                    d="M24 4A20 20 0 0 0 24 44L21 31L26 24L20 16L24 4Z"
                                    fill={isTampered ? '#d92d20' : '#15803d'}
                                  />
                                </g>
                                {/* Right half of seal */}
                                <g
                                  style={{
                                    transform: `translate(${crackAmount * 4.5}px, ${crackAmount * 1.5}px) rotate(${crackAmount * 12}deg)`,
                                    transformOrigin: '24px 24px',
                                  }}
                                >
                                  <path
                                    d="M24 4A20 20 0 0 1 24 44L21 31L26 24L20 16L24 4Z"
                                    fill={isTampered ? '#b42318' : '#166534'}
                                  />
                                </g>
                                {/* Check or cracked X glyph */}
                                {!isTampered && !verifySpinning && (
                                  <path
                                    d="M16.5 24.5L21.5 29.5L31.5 19"
                                    stroke="#ffffff"
                                    strokeWidth="3.2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                )}
                                {verifySpinning && (
                                  <circle cx="24" cy="24" r="7" stroke="#ffffff" strokeWidth="2.5" strokeDasharray="18 14" />
                                )}
                              </svg>

                              <div>
                                <p className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#6e6e6e]">
                                  {verifySpinning
                                    ? 'Checking Ed25519 signature…'
                                    : isTampered
                                      ? 'Signature verification failed'
                                      : 'Ed25519 signature valid'}
                                </p>
                                <span
                                  className={`font-display text-[28px] md:text-[34px] font-medium leading-none ${
                                    isTampered ? 'text-[#b42318]' : 'text-[#166534]'
                                  }`}
                                >
                                  {verifySpinning ? 'Checking…' : isTampered ? 'Changed' : 'Genuine'}
                                </span>
                              </div>
                            </div>

                            <span className="font-mono text-[11px] text-[#666] shrink-0">
                              {verifySpinning ? '…' : '0.8ms'}
                            </span>
                          </div>

                          <div className="rounded-xl bg-[#fafafa] border border-black/10 p-3.5 text-[12px] md:text-[13px]">
                            <p className="font-medium text-[#111111]">
                              Skills:{' '}
                              <span>Python APIs, SQL &amp; Databases</span>
                              {editedWord && (
                                <span className="ml-1.5 inline-block rounded px-1.5 py-0.5 font-mono text-[11px] bg-[#d92d20]/16 text-[#b42318] border border-[#d92d20]/40 font-semibold">
                                  + {editedWord}
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-[#666] mt-1.5">
                              {isTampered ? (
                                <span className="inline-flex items-center gap-1 text-[#b42318] font-medium">
                                  <ShieldAlert size={12} /> Edited word highlighted in red — seal cracked
                                </span>
                              ) : (
                                'Proves integrity & signer — not full mastery or unaided authorship.'
                              )}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}

                {/* Curved-path Animated Cursor strictly inside the stage */}
                {!reduced && (
                  <div
                    className="pointer-events-none absolute z-30"
                    style={{
                      left: `${cursor.x}%`,
                      top: `${cursor.y}%`,
                      transform: 'translate(-4px, -4px)',
                    }}
                    aria-hidden="true"
                  >
                    {cursor.clicking && (
                      <span className="absolute -left-3 -top-3 h-7 w-7 rounded-full border-2 border-[#ff4800] opacity-80 animate-ping" />
                    )}
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                      <path
                        d="M4 3L19 11L12 13L9 20L4 3Z"
                        fill="#111111"
                        stroke="#ffffff"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                )}
              </div>

              {/* Caption pill */}
              <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex justify-center z-40">
                <div className="rounded-full bg-[#111111]/90 backdrop-blur-sm px-4 py-1.5 text-[11px] md:text-[12px] text-white/95 border border-white/10 truncate max-w-[94%]">
                  {chapter.caption}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="mt-3.5 px-2 flex flex-col sm:flex-row items-center gap-3 text-white">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause demo video' : 'Play demo video'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
            >
              {playing ? <Pause size={15} /> : <Play size={15} className="ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setTime(0)
                setPlaying(true)
              }}
              aria-label="Restart demo video"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
            >
              <RotateCcw size={14} />
            </button>
            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={soundOn ? 'Mute demo sound' : 'Unmute demo sound'}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 transition-colors cursor-pointer ${
                soundOn
                  ? 'bg-[#ff4800] text-white hover:bg-[#e64100]'
                  : 'bg-white/10 text-white/80 hover:bg-white/20'
              }`}
            >
              {soundOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
              <span className="hidden sm:inline text-[11px] font-medium">
                {soundOn ? 'On' : 'Sound'}
              </span>
            </button>
            <span className="font-mono text-[11.5px] text-white/70 ml-1 whitespace-nowrap shrink-0">
              {formatSec(time)} / 00:24
            </span>
          </div>

          <div className="relative flex-1 w-full flex flex-col gap-1.5">
            <div className="relative flex items-center">
              <div
                className="pointer-events-none absolute left-0 h-1 rounded-full bg-[#ff4800]"
                style={{ width: `${(time / DURATION) * 100}%` }}
              />
              <input
                type="range"
                min={0}
                max={DURATION}
                step={0.05}
                value={time}
                onChange={(e) => setTime(Number(e.target.value))}
                aria-label="Demo timeline scrubber"
                className="sp-scrubber relative z-10 w-full h-4"
              />
            </div>

            <div className="flex items-center justify-between px-0.5">
              {CHAPTERS.map((ch) => {
                const active = chapter.id === ch.id
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setTime(Math.min(DURATION, ch.start + 0.1))}
                    className="group inline-flex items-center gap-1 cursor-pointer"
                    title={ch.label}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full transition-colors ${
                        active ? 'bg-[#ff4800] scale-125' : 'bg-white/30 group-hover:bg-white/70'
                      }`}
                    />
                    <span
                      className={`hidden md:inline text-[10px] transition-colors ${
                        active ? 'text-white font-medium' : 'text-white/45 group-hover:text-white/80'
                      }`}
                    >
                      {ch.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
