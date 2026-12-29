// Lightweight pure Web Audio API SFX for the SkillProof 24s demo player.
// Zero external audio files — synthesized on the fly and gated by user gesture.

let audioCtx: AudioContext | null = null

export function ensureAudio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!audioCtx) {
    audioCtx = new Ctx()
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume()
  }
  return audioCtx
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  freqEnd?: number,
  delay = 0,
) {
  const ctx = ensureAudio()
  if (!ctx || ctx.state !== 'running') return
  const now = ctx.currentTime + delay

  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, now)
  if (freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration)
  }

  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(now)
  osc.stop(now + duration + 0.02)
}

export function playClick() {
  playTone(620, 0.055, 'triangle', 0.07, 240)
}

export function playTick() {
  playTone(880, 0.04, 'sine', 0.035, 760)
}

export function playAmber() {
  playTone(440, 0.14, 'triangle', 0.06, 420, 0)
  playTone(392, 0.18, 'triangle', 0.055, 360, 0.12)
}

export function playApprove() {
  playTone(523.25, 0.12, 'sine', 0.06, undefined, 0)
  playTone(659.25, 0.16, 'sine', 0.065, undefined, 0.08)
}

export function playStamp() {
  // Subtle physical thump + crisp glass ping
  playTone(150, 0.14, 'sine', 0.11, 52, 0)
  playTone(1046.5, 0.22, 'sine', 0.045, 980, 0.02)
}

export function playSuccess() {
  playTone(523.25, 0.16, 'sine', 0.06, undefined, 0)
  playTone(659.25, 0.16, 'sine', 0.06, undefined, 0.09)
  playTone(783.99, 0.28, 'sine', 0.07, undefined, 0.18)
}

export function playError() {
  playTone(230, 0.14, 'sawtooth', 0.04, 185, 0)
  playTone(175, 0.24, 'sawtooth', 0.045, 130, 0.11)
}
