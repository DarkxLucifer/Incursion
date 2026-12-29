import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import gsap from 'gsap'
import { MotionPathPlugin } from 'gsap/MotionPathPlugin'

gsap.registerPlugin(MotionPathPlugin)

const HEADLINE_LINES = ['Show your work,', 'not just your', 'college']

export function HeroSection() {
  const rootRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(root)

      if (reduced) {
        gsap.set(q('.sp-hl-line'), { yPercent: 0, opacity: 1 })
        gsap.set(q('.sp-divider'), { scaleY: 1 })
        gsap.set(q('.sp-scene-wrap, .sp-right-col, .sp-hero-cta'), { opacity: 1, y: 0 })
        gsap.set(q('#sp-card'), { opacity: 1, scale: 1, y: 0 })
        gsap.set(q('#sp-ink-mark, #sp-verified-pill'), { opacity: 1, scale: 1 })
        gsap.set(q('#sp-stamp-3d, #sp-stamp-shadow, .sp-code-chip, .sp-stream-path'), {
          opacity: 0,
        })
        gsap.set(q('#sp-verified-check, #sp-ink-check'), { strokeDashoffset: 0 })
        return
      }

      // Prepare self-drawing checkmarks
      const checkPaths = Array.from(
        root.querySelectorAll<SVGPathElement>('#sp-verified-check, #sp-ink-check'),
      )
      checkPaths.forEach((p) => {
        const len = p.getTotalLength()
        gsap.set(p, { strokeDasharray: len, strokeDashoffset: len })
      })

      const streamPaths = Array.from(root.querySelectorAll<SVGPathElement>('.sp-stream-path'))
      streamPaths.forEach((p) => {
        const len = p.getTotalLength()
        gsap.set(p, { strokeDasharray: len, strokeDashoffset: len, opacity: 0 })
      })

      // Initial states
      gsap.set(q('.sp-hl-line'), { yPercent: 108, opacity: 0 })
      gsap.set(q('.sp-divider'), { scaleY: 0, transformOrigin: 'top center' })
      gsap.set(q('.sp-scene-wrap'), { opacity: 0, y: 16 })
      gsap.set(q('.sp-right-col, .sp-hero-cta'), { opacity: 0, y: 16 })
      gsap.set(q('#sp-card'), { opacity: 0, scale: 0.88, y: 26, transformOrigin: 'center center' })
      gsap.set(q('#sp-ink-mark'), { opacity: 0, scale: 0.85, transformOrigin: 'center center' })
      gsap.set(q('#sp-verified-pill'), { opacity: 0, y: 4 })
      gsap.set(q('#sp-ripple-ring'), { opacity: 0, scale: 0.92, transformOrigin: 'center center' })
      gsap.set(q('#sp-stamp-3d'), {
        opacity: 0,
        y: -115,
        x: 6,
        rotation: -6,
        scaleX: 1,
        scaleY: 1,
        transformOrigin: 'center bottom',
      })
      gsap.set(q('#sp-stamp-shadow'), { opacity: 0, scale: 0.4, transformOrigin: 'center center' })
      gsap.set(q('.sp-code-chip'), { opacity: 0, scale: 0.72, transformOrigin: 'center center' })

      // ── MASTER ENTRANCE TIMELINE (deterministic 0..4.3s) ──
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } })

      // 0.2s Headline rises line by line
      tl.to(
        q('.sp-hl-line'),
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.62,
          stagger: 0.09,
          ease: 'power4.out',
        },
        0.18,
      )

      // 0.55s Dividers draw downward; illustration fades in
      tl.to(q('.sp-divider'), { scaleY: 1, duration: 0.68, stagger: 0.05, ease: 'power3.out' }, 0.52)
      tl.to(q('.sp-scene-wrap'), { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }, 0.58)

      // 1.0s Screen light warms on
      tl.to(q('#sp-face-glow'), { opacity: 0.85, duration: 0.55 }, 0.95)

      // 1.35s Curved dashed guide paths draw upward out of screen
      tl.to(
        streamPaths,
        { strokeDashoffset: 0, opacity: 0.62, duration: 0.7, stagger: 0.1 },
        1.32,
      )

      // 1.45s -> 2.75s Code chips travel along real curved bezier paths into the card
      const chipConfig = [
        { chip: '#sp-chip-1', path: '#sp-curve-1', delay: 1.42 },
        { chip: '#sp-chip-2', path: '#sp-curve-2', delay: 1.58 },
        { chip: '#sp-chip-3', path: '#sp-curve-3', delay: 1.74 },
      ]
      chipConfig.forEach(({ chip, path, delay }) => {
        const pathEl = root.querySelector<SVGPathElement>(path)
        tl.to(q(chip), { opacity: 1, scale: 1, duration: 0.22 }, delay)
        if (pathEl) {
          tl.to(
            q(chip),
            {
              motionPath: {
                path: pathEl,
                align: pathEl,
                alignOrigin: [0.5, 0.5],
                start: 0,
                end: 1,
              },
              duration: 1.08,
              ease: 'power2.inOut',
            },
            delay,
          )
        }
        tl.to(q(chip), { opacity: 0, scale: 0.65, duration: 0.22 }, delay + 0.86)
      })

      // Fade guide curves slightly as card condenses
      tl.to(streamPaths, { opacity: 0.22, duration: 0.45 }, 2.6)

      // 2.55s SkillProof card rises & merges into focus
      tl.to(
        q('#sp-card'),
        { opacity: 1, scale: 1, y: 0, duration: 0.55, ease: 'back.out(1.25)' },
        2.55,
      )

      // 3.15s 3D hand stamp drops with contact shadow
      tl.to(q('#sp-stamp-shadow'), { opacity: 0.38, scale: 1.15, duration: 0.28, ease: 'power2.in' }, 3.14)
      tl.to(q('#sp-stamp-3d'), { opacity: 1, duration: 0.08 }, 3.12)
      tl.to(
        q('#sp-stamp-3d'),
        { y: 0, x: 0, rotation: 0, duration: 0.26, ease: 'power3.in' },
        3.14,
      )

      // 3.4s Impact squash + card bounce + orange expanding ring + ink seal stamped!
      tl.to(
        q('#sp-stamp-3d'),
        { scaleY: 0.84, scaleX: 1.12, duration: 0.09, ease: 'power2.out' },
        3.4,
      )
      tl.to(
        q('#sp-card'),
        { y: 6, scale: 0.968, duration: 0.1, ease: 'power2.out' },
        3.4,
      )
      tl.to(q('#sp-ink-mark'), { opacity: 1, scale: 1, duration: 0.14 }, 3.44)
      tl.to(
        q('#sp-ripple-ring'),
        { opacity: 0.82, scale: 1.0, duration: 0.08 },
        3.42,
      )
      tl.to(
        q('#sp-ripple-ring'),
        { opacity: 0, scale: 1.16, duration: 0.68, ease: 'power2.out' },
        3.48,
      )
      // Rebound follow-through
      tl.to(
        q('#sp-card'),
        { y: 0, scale: 1, duration: 0.42, ease: 'elastic.out(1, 0.55)' },
        3.5,
      )
      // Stamp lifts smoothly back up and fades out leaving the permanent ink seal
      tl.to(
        q('#sp-stamp-3d'),
        { scaleY: 1.04, scaleX: 0.96, y: -58, opacity: 0, duration: 0.38, ease: 'power2.out' },
        3.54,
      )
      tl.to(q('#sp-stamp-shadow'), { opacity: 0, scale: 0.5, duration: 0.3 }, 3.54)

      // 3.55s Checkmarks draw themselves + right text & CTA settle crisply before 4.0s
      tl.to(q('#sp-verified-pill'), { opacity: 1, y: 0, duration: 0.28 }, 3.58)
      tl.to(q('#sp-ink-check'), { strokeDashoffset: 0, duration: 0.26, ease: 'power2.out' }, 3.6)
      tl.to(q('#sp-verified-check'), { strokeDashoffset: 0, duration: 0.28, ease: 'power2.out' }, 3.66)
      tl.to(q('.sp-right-col'), { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, 3.56)
      tl.to(q('.sp-hero-cta'), { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, 3.56)

      // ── LIVING ORGANIC LOOPS (asynchronous so nothing moves in sync) ──
      // Chest gently rising while breathing (4.6s)
      gsap.to(q('#sp-torso-breath'), {
        scaleY: 1.022,
        y: -2.2,
        transformOrigin: 'center bottom',
        duration: 2.3,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
        delay: 0.9,
      })

      // Subtle head tilt out of sync with breathing (5.7s)
      gsap.to(q('#sp-head-group'), {
        rotation: 1.9,
        y: 1.2,
        transformOrigin: '165px 245px',
        duration: 2.85,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
        delay: 1.35,
      })

      // Subtle screen glow flickering softly on face
      const flickerScreen = () => {
        const nextOpacity = 0.55 + Math.random() * 0.42
        gsap.to(q('#sp-face-glow'), {
          opacity: nextOpacity,
          duration: 0.22 + Math.random() * 0.45,
          ease: 'sine.inOut',
        })
        gsap.to(q('#sp-screen-bars'), {
          y: -1.5 + Math.random() * 3,
          opacity: 0.72 + Math.random() * 0.28,
          duration: 0.28 + Math.random() * 0.4,
        })
        gsap.delayedCall(0.4 + Math.random() * 0.85, flickerScreen)
      }
      gsap.delayedCall(1.1, flickerScreen)

      // Eyes scanning horizontally across the laptop screen
      const scanEyes = () => {
        const shiftX = Math.random() * 3.4 - 0.8
        const shiftY = Math.random() * 1.1 - 0.4
        gsap.to(q('#sp-pupils'), {
          x: shiftX,
          y: shiftY,
          duration: 0.24 + Math.random() * 0.25,
          ease: 'power2.out',
        })
        gsap.delayedCall(0.9 + Math.random() * 1.8, scanEyes)
      }
      gsap.delayedCall(1.2, scanEyes)

      // Random natural blinks
      const blinkEyes = () => {
        const btl = gsap.timeline()
        btl
          .to(q('#sp-eyelids'), { scaleY: 1, duration: 0.06, ease: 'power2.in' })
          .to(q('#sp-eyelids'), { scaleY: 0, duration: 0.1, ease: 'power2.out' })
        gsap.delayedCall(2.2 + Math.random() * 3.2, blinkEyes)
      }
      gsap.set(q('#sp-eyelids'), { scaleY: 0, transformOrigin: 'top center' })
      gsap.delayedCall(1.9, blinkEyes)

      // Uneven typing bursts with pauses for left and right fingers
      const typingBurst = (selector: string, baseDelay: number) => {
        const runBurst = () => {
          const strikes = 3 + Math.floor(Math.random() * 4)
          const btl = gsap.timeline({
            onComplete: () => {
              gsap.delayedCall(0.55 + Math.random() * 1.4, runBurst)
            },
          })
          for (let i = 0; i < strikes; i++) {
            const tapDur = 0.06 + Math.random() * 0.06
            const dy = -(2.2 + Math.random() * 2.8)
            btl
              .to(q(selector), { y: dy, duration: tapDur, ease: 'power2.out' })
              .to(q(selector), { y: 0, duration: tapDur * 1.25, ease: 'power2.in' })
          }
        }
        gsap.delayedCall(baseDelay, runBurst)
      }
      typingBurst('#sp-fingers-l', 1.0)
      typingBurst('#sp-fingers-r', 1.18)

      // Expose seek helper strictly for visual QA inspection
      ;(window as unknown as { __seekHero?: (sec: number) => void }).__seekHero = (sec: number) => {
        tl.pause(sec)
      }
    }, root)

    return () => {
      delete (window as unknown as { __seekHero?: (sec: number) => void }).__seekHero
      ctx.revert()
    }
  }, [])

  return (
    <section
      id="hero"
      ref={rootRef}
      className="relative bg-[#fafafa] pt-24 md:pt-28 pb-28 md:pb-32 overflow-x-clip"
    >
      {/* Smaller, refined orange half-seals framing outer edges on tablet/desktop (hidden on tiny phones so copy stays 100% legible) */}
      <div
        className="hidden sm:block pointer-events-none absolute -left-[82px] md:-left-[104px] bottom-[34px] md:bottom-[54px] h-[156px] w-[156px] md:h-[208px] md:w-[208px] rounded-full bg-[#ff4800] z-0"
        aria-hidden="true"
      >
        <div className="absolute inset-4 md:inset-5 rounded-full border-[1.5px] border-dashed border-white/40" />
        <div className="absolute inset-9 md:inset-11 rounded-full border border-white/25" />
      </div>

      <div
        className="hidden sm:block pointer-events-none absolute -right-[82px] md:-right-[104px] bottom-[34px] md:bottom-[54px] h-[156px] w-[156px] md:h-[208px] md:w-[208px] rounded-full bg-[#ff4800] z-0"
        aria-hidden="true"
      >
        <div className="absolute inset-4 md:inset-5 rounded-full border-[1.5px] border-dashed border-white/40" />
        <div className="absolute inset-9 md:inset-11 rounded-full border border-white/25" />
      </div>

      <div className="relative z-10 mx-auto max-w-[1320px] px-6 md:px-10">
        {/* Three-column editorial grid with wider left column for exact 3-line headline */}
        <div className="relative grid grid-cols-1 lg:grid-cols-[minmax(330px,1.06fr)_minmax(420px,1.3fr)_minmax(255px,0.82fr)] gap-10 lg:gap-0 items-center">
          <span
            aria-hidden="true"
            className="sp-divider hidden lg:block absolute left-0 top-0 bottom-0 w-px bg-black/12"
          />
          <span
            aria-hidden="true"
            className="sp-divider hidden lg:block absolute right-0 top-0 bottom-0 w-px bg-black/12"
          />

          {/* ── COLUMN 1: Headline guaranteed 3 lines ── */}
          <div className="lg:px-8 xl:px-10 lg:py-8 order-1">
            <h1 className="font-display text-[36px] sm:text-[42px] lg:text-[42px] xl:text-[48px] font-medium tracking-[-0.045em] leading-[1.07] text-[#111111]">
              {HEADLINE_LINES.map((line, i) => (
                <span key={line} className="block overflow-hidden lg:whitespace-nowrap">
                  <span className="sp-hl-line block">
                    {line}
                    {i === HEADLINE_LINES.length - 1 && (
                      <span className="text-[#ff4800]">.</span>
                    )}
                  </span>
                </span>
              ))}
            </h1>
          </div>

          {/* ── COLUMN 2: Semi-realistic 3/4 editorial SVG student + GSAP timeline ── */}
          <div className="relative lg:px-5 lg:py-2 flex flex-col items-center order-2">
            <span
              aria-hidden="true"
              className="sp-divider hidden lg:block absolute left-0 top-0 bottom-0 w-px bg-black/12"
            />
            <span
              aria-hidden="true"
              className="sp-divider hidden lg:block absolute right-0 top-0 bottom-0 w-px bg-black/12"
            />

            <div className="sp-scene-wrap w-full max-w-[440px]">
              <svg
                viewBox="0 0 460 400"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-full h-auto overflow-visible"
                role="img"
                aria-label="Semi-realistic editorial illustration of a student coding in three-quarter view as code lines arc from the laptop into a verified SkillProof card stamped by a wooden hand stamp"
              >
                <defs>
                  {/* Soft ambient lighting & shading */}
                  <radialGradient id="sp-halo" cx="50%" cy="54%" r="48%">
                    <stop offset="0%" stopColor="#eeece6" stopOpacity="1" />
                    <stop offset="100%" stopColor="#fafafa" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="sp-skin-base" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#e8b893" />
                    <stop offset="60%" stopColor="#d79f78" />
                    <stop offset="100%" stopColor="#bc835e" />
                  </linearGradient>
                  <linearGradient id="sp-skin-shadow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#c48a64" />
                    <stop offset="100%" stopColor="#9f6c4c" />
                  </linearGradient>
                  <radialGradient id="sp-face-screen-light" cx="85%" cy="55%" r="65%">
                    <stop offset="0%" stopColor="#bfe4ef" stopOpacity="0.58" />
                    <stop offset="45%" stopColor="#ff9b70" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#e8b893" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="sp-hair" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#262427" />
                    <stop offset="55%" stopColor="#171618" />
                    <stop offset="100%" stopColor="#0f0e10" />
                  </linearGradient>
                  <linearGradient id="sp-shirt" x1="0" y1="0" x2="0.8" y2="1">
                    <stop offset="0%" stopColor="#2c3a42" />
                    <stop offset="55%" stopColor="#1e282e" />
                    <stop offset="100%" stopColor="#13191d" />
                  </linearGradient>
                  <linearGradient id="sp-shirt-fold" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#3c4f59" />
                    <stop offset="100%" stopColor="#202b32" />
                  </linearGradient>
                  <linearGradient id="sp-laptop-metal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#d8d8d4" />
                    <stop offset="100%" stopColor="#b0b0ac" />
                  </linearGradient>
                  <linearGradient id="sp-screen-grad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#19232c" />
                    <stop offset="100%" stopColor="#0d1318" />
                  </linearGradient>
                  <linearGradient id="sp-wood" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#4a2e1f" />
                    <stop offset="40%" stopColor="#7a4c33" />
                    <stop offset="75%" stopColor="#583724" />
                    <stop offset="100%" stopColor="#2e1c12" />
                  </linearGradient>
                  <linearGradient id="sp-brass" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#8c6d3f" />
                    <stop offset="45%" stopColor="#d9ba7b" />
                    <stop offset="100%" stopColor="#6f552f" />
                  </linearGradient>
                  <filter id="sp-card-elev" x="-16%" y="-20%" width="132%" height="150%">
                    <feDropShadow dx="0" dy="10" stdDeviation="11" floodColor="#111111" floodOpacity="0.1" />
                  </filter>
                  <clipPath id="sp-face-clip">
                    <path d="M168 182C168 160 183 148 202 150C219 152 228 166 227 183C226 196 224 205 220 212C216 219 208 225 198 224C184 223 169 206 168 182Z" />
                  </clipPath>
                </defs>

                {/* Soft circular editorial backdrop */}
                <circle cx="228" cy="252" r="142" fill="url(#sp-halo)" />

                {/* ── CURVED BEZIER PATHS FROM SCREEN TO CARD (arcing cleanly RIGHT of student face!) ── */}
                <path
                  id="sp-curve-1"
                  className="sp-stream-path"
                  d="M372 232 C382 186, 352 152, 294 126"
                  stroke="#60a8c0"
                  strokeWidth="1.25"
                  fill="none"
                />
                <path
                  id="sp-curve-2"
                  className="sp-stream-path"
                  d="M386 226 C408 178, 386 142, 326 122"
                  stroke="#111111"
                  strokeWidth="1.1"
                  fill="none"
                />
                <path
                  id="sp-curve-3"
                  className="sp-stream-path"
                  d="M396 238 C428 190, 408 148, 344 124"
                  stroke="#ff4800"
                  strokeWidth="1.25"
                  fill="none"
                />

                {/* ── DESK SURFACE & PROPS ── */}
                <g id="sp-desk">
                  {/* Soft contact shadow under desk */}
                  <ellipse cx="236" cy="364" rx="188" ry="12" fill="rgba(17,17,17,0.06)" />
                  {/* Perspective tabletop */}
                  <path d="M22 330H438L448 352H12L22 330Z" fill="#efede8" />
                  <rect x="12" y="352" width="436" height="8" rx="2" fill="#d9d6ce" />
                  <line x1="22" y1="330" x2="438" y2="330" stroke="rgba(17,17,17,0.12)" strokeWidth="1" />

                  {/* Matte notebook stack on left */}
                  <path d="M40 330L86 322L108 334L60 342L40 330Z" fill="#d4d9dc" stroke="rgba(17,17,17,0.18)" strokeWidth="0.9" />
                  <path d="M42 325L88 317L108 329L62 337L42 325Z" fill="#ffffff" stroke="rgba(17,17,17,0.18)" strokeWidth="0.9" />

                  {/* Terracotta mug */}
                  <g transform="translate(66, 286)">
                    <ellipse cx="14" cy="40" rx="13" ry="3.2" fill="rgba(17,17,17,0.12)" />
                    <path d="M24 14H29C33 14 33 27 29 27H24" stroke="#8f4d35" strokeWidth="2.4" fill="none" />
                    <rect x="3" y="8" width="21" height="31" rx="4" fill="#c96f4e" />
                    <rect x="6" y="10" width="5" height="27" rx="2" fill="rgba(255,255,255,0.2)" />
                    <ellipse cx="13.5" cy="9.5" rx="10.5" ry="2.6" fill="#5e3424" />
                  </g>
                </g>

                {/* ── ERGONOMIC CHAIR BACKREST ── */}
                <g id="sp-chair">
                  <path
                    d="M84 228C84 214 96 206 112 206C124 206 132 214 134 228L142 332H96L84 228Z"
                    fill="#dedbd4"
                    stroke="rgba(17,17,17,0.16)"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M90 230C90 220 98 214 108 214"
                    stroke="rgba(255,255,255,0.5)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </g>

                {/* ── STUDENT TORSO & CLOTHING FOLDS (breathing layer) ── */}
                <g id="sp-torso-breath">
                  {/* Main back-to-chest 3/4 silhouette */}
                  <path
                    d="M110 336C110 278 130 238 176 232C206 228 228 242 238 272L254 336H110Z"
                    fill="url(#sp-shirt)"
                  />
                  {/* Soft chest highlight */}
                  <path
                    d="M192 246C212 254 225 278 232 320"
                    stroke="rgba(191,228,239,0.22)"
                    strokeWidth="7"
                    strokeLinecap="round"
                  />
                  {/* Realistic shoulder seam & fabric crease folds */}
                  <path
                    d="M138 264C154 256 172 256 186 266"
                    stroke="rgba(255,255,255,0.11)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <path
                    d="M126 296C146 292 164 298 178 312"
                    stroke="rgba(0,0,0,0.28)"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                  <path
                    d="M148 246C154 274 150 304 140 334"
                    stroke="rgba(0,0,0,0.22)"
                    strokeWidth="2.2"
                  />
                  {/* Hoodie collar wrap */}
                  <path
                    d="M158 232C168 248 202 248 214 234C212 222 198 216 178 218C164 220 156 225 158 232Z"
                    fill="url(#sp-shirt-fold)"
                  />
                  {/* Back arm resting forward toward keyboard */}
                  <path
                    d="M214 256C228 274 248 294 272 308L265 322C236 312 214 292 200 268Z"
                    fill="#182026"
                  />
                </g>

                {/* ── HEAD GROUP (subtle tilt, neck, face, ear, hair, eyes, screen glow) ── */}
                <g id="sp-head-group">
                  {/* Neck with cast jaw shadow */}
                  <path
                    d="M174 205L204 208L206 236C194 242 178 240 168 232L174 205Z"
                    fill="url(#sp-skin-base)"
                  />
                  <path d="M175 212C184 220 197 221 205 214L204 207L175 205Z" fill="rgba(90,52,32,0.22)" />

                  {/* Ear in 3/4 view */}
                  <ellipse cx="168" cy="190" rx="7.5" ry="10" fill="#d39a74" />
                  <path d="M167 185C169 186 170 191 168 194" stroke="#9e6d4d" strokeWidth="1.2" strokeLinecap="round" fill="none" />

                  {/* Sculpted 3/4 profile head shape */}
                  <path
                    d="M168 182C168 160 183 148 202 150C219 152 228 166 227 183C226 196 224 205 220 212C216 219 208 225 198 224C184 223 169 206 168 182Z"
                    fill="url(#sp-skin-base)"
                  />

                  {/* Subtle nose bridge & tip in 3/4 side view */}
                  <path
                    d="M223 181C228 188 231 193 229 197C227 199 223 199 220 198"
                    fill="#d79f78"
                    stroke="rgba(120,70,45,0.38)"
                    strokeWidth="1.15"
                    strokeLinecap="round"
                  />

                  {/* Cheek shadow contour */}
                  <ellipse cx="192" cy="198" rx="14" ry="8" fill="rgba(140,86,56,0.12)" />
                  {/* Subtle focused brow */}
                  <path d="M206 177C211 175.5 217 176 221 177.5" stroke="#221e1c" strokeWidth="1.8" strokeLinecap="round" />
                  <path d="M190 177.5C194 176 199 176 202 177" stroke="#221e1c" strokeWidth="1.6" strokeLinecap="round" />

                  {/* Mouth (calm slight focus) */}
                  <path d="M210 209C214 211 218 210.5 220 209" stroke="#995f44" strokeWidth="1.5" strokeLinecap="round" fill="none" />

                  {/* Eyes layer (white sclera + moving pupils + blinking eyelids) */}
                  <g id="sp-eyes">
                    <ellipse cx="212.5" cy="184.5" rx="4.2" ry="2.7" fill="#fdfdfd" />
                    <ellipse cx="196.5" cy="185" rx="3.2" ry="2.4" fill="#fdfdfd" />
                    <g id="sp-pupils">
                      <circle cx="213.8" cy="184.8" r="1.85" fill="#181515" />
                      <circle cx="214.4" cy="184.2" r="0.55" fill="#ffffff" />
                      <circle cx="197.6" cy="185.2" r="1.6" fill="#181515" />
                      <circle cx="198.1" cy="184.6" r="0.45" fill="#ffffff" />
                    </g>
                    {/* Upper lash lines */}
                    <path d="M208 183.5C211 181.6 215 181.7 217.5 183.7" stroke="#181515" strokeWidth="1.2" strokeLinecap="round" fill="none" />
                    <path d="M193 184C195.5 182.3 198.5 182.5 200.2 184.3" stroke="#181515" strokeWidth="1.1" strokeLinecap="round" fill="none" />
                    {/* Eyelids (animated scaleY 0 -> 1 -> 0 for natural blinking) */}
                    <g id="sp-eyelids">
                      <rect x="207.8" y="181.5" width="10" height="6.2" rx="2" fill="#d79f78" />
                      <rect x="192.6" y="182" width="8.5" height="5.8" rx="2" fill="#d79f78" />
                    </g>
                  </g>

                  {/* Soft screen light glow flickering across face */}
                  <g clipPath="url(#sp-face-clip)">
                    <ellipse
                      id="sp-face-glow"
                      cx="228"
                      cy="192"
                      rx="36"
                      ry="44"
                      fill="url(#sp-face-screen-light)"
                      opacity="0.4"
                    />
                  </g>

                  {/* Thin editorial glasses in 3/4 perspective */}
                  <g id="sp-glasses">
                    <rect x="206" y="179" width="14" height="10.5" rx="3.2" stroke="#1e1c1b" strokeWidth="1.4" fill="rgba(191,228,239,0.12)" />
                    <rect x="190.5" y="179.5" width="12.5" height="10" rx="3" stroke="#1e1c1b" strokeWidth="1.3" fill="rgba(191,228,239,0.08)" />
                    <line x1="203" y1="184" x2="206" y2="184" stroke="#1e1c1b" strokeWidth="1.3" />
                    <line x1="190.5" y1="183.5" x2="170" y2="186" stroke="#1e1c1b" strokeWidth="1.2" />
                    {/* Subtle lens specular slash */}
                    <line x1="209" y1="187.5" x2="213" y2="181" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" strokeLinecap="round" />
                  </g>

                  {/* Layered, softly sculpted dark hair */}
                  <path
                    d="M161 184C156 164 166 141 190 137C214 133 230 146 229 162C222 158 214 156 205 159C196 162 190 158 182 162C175 166 175 178 171 182C167 177 163 179 161 184Z"
                    fill="url(#sp-hair)"
                  />
                  {/* Hair volume strand highlights */}
                  <path
                    d="M174 151C186 143 203 141 217 146"
                    stroke="rgba(255,255,255,0.16)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <path
                    d="M169 164C178 156 190 153 201 154"
                    stroke="rgba(255,255,255,0.1)"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </g>

                {/* ── FRONT ARM (overlapping torso, resting cleanly to keyboard) ── */}
                <g id="sp-front-arm">
                  <path
                    d="M142 252C150 280 176 306 238 318L244 334C172 332 132 308 122 272C119 258 128 244 142 252Z"
                    fill="url(#sp-shirt-fold)"
                  />
                  {/* Sleeve fabric creases */}
                  <path d="M148 286C160 286 166 296 168 308" stroke="rgba(0,0,0,0.28)" strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M178 308C190 308 198 315 202 325" stroke="rgba(255,255,255,0.1)" strokeWidth="2" strokeLinecap="round" />
                  {/* Sleeve cuff */}
                  <path d="M236 315L246 316L248 334L236 333Z" fill="#182126" />
                </g>

                {/* ── LAPTOP (angled 3/4 view with glowing syntax screen) ── */}
                <g id="sp-laptop">
                  {/* Soft shadow underneath base */}
                  <ellipse cx="322" cy="336" rx="88" ry="6" fill="rgba(17,17,17,0.12)" />
                  {/* Aluminum base deck */}
                  <path
                    d="M236 330L378 320L402 330L256 338L236 330Z"
                    fill="url(#sp-laptop-metal)"
                    stroke="rgba(17,17,17,0.18)"
                    strokeWidth="0.9"
                  />
                  <path d="M256 338L402 330V334L256 342Z" fill="#9a9a96" />
                  {/* Subtle keyboard wells */}
                  <path d="M266 328L358 322L368 327L276 333Z" fill="#3a3d40" opacity="0.72" />

                  {/* Open display hinge + tilted screen bezel facing left-toward-student */}
                  <path
                    d="M364 322L394 228C395.5 223 400 220 405 220L413 221L381 324Z"
                    fill="#1a1d20"
                  />
                  <path
                    id="sp-screen"
                    d="M358 320L388 228L394 228L364 322Z"
                    fill="url(#sp-screen-grad)"
                  />
                  {/* Screen light cone spilling gently leftward onto student face & hands */}
                  <path
                    d="M388 228L220 156L208 226L358 320Z"
                    fill="url(#sp-face-screen-light)"
                    opacity="0.32"
                  />
                  {/* Tiny animated syntax bars along screen edge */}
                  <g id="sp-screen-bars">
                    <line x1="383" y1="242" x2="380" y2="252" stroke="#60a8c0" strokeWidth="2.4" strokeLinecap="round" />
                    <line x1="378" y1="258" x2="373" y2="272" stroke="#ff4800" strokeWidth="2.4" strokeLinecap="round" />
                    <line x1="371" y1="278" x2="367" y2="290" stroke="#a6e3a1" strokeWidth="2.2" strokeLinecap="round" />
                  </g>
                </g>

                {/* ── ARTICULATED HANDS & FINGERS (uneven typing bursts) ── */}
                <g id="sp-fingers-r">
                  {/* Back right hand near upper keyboard row */}
                  <path
                    d="M266 312C276 307 288 308 296 314C302 318 300 322 293 322H268Z"
                    fill="url(#sp-skin-shadow)"
                  />
                </g>
                <g id="sp-fingers-l">
                  {/* Front left hand resting over lower keyboard row with fingers */}
                  <path
                    d="M244 318C258 313 272 315 282 321C286 324 282 329 275 329C265 330 250 330 244 326Z"
                    fill="url(#sp-skin-base)"
                  />
                  <path d="M268 317L282 320M266 322L280 324" stroke="rgba(120,70,45,0.35)" strokeWidth="1" strokeLinecap="round" />
                </g>

                {/* ── CURVED-PATH CODE CHIPS (visible around 1.4s..2.8s) ── */}
                <g id="sp-chip-1" className="sp-code-chip">
                  <rect x="-52" y="-12" width="104" height="24" rx="12" fill="#ffffff" stroke="rgba(17,17,17,0.14)" />
                  <circle cx="-40" cy="0" r="3" fill="#60a8c0" />
                  <text x="-31" y="3.5" fontSize="9.2" fontFamily="Geist Mono, monospace" fill="#111111">
                    pytest: 16/16
                  </text>
                </g>
                <g id="sp-chip-2" className="sp-code-chip">
                  <rect x="-54" y="-12" width="108" height="24" rx="12" fill="#ffffff" stroke="rgba(17,17,17,0.14)" />
                  <circle cx="-42" cy="0" r="3" fill="#111111" />
                  <text x="-33" y="3.5" fontSize="9.2" fontFamily="Geist Mono, monospace" fill="#111111">
                    def verify(sig)
                  </text>
                </g>
                <g id="sp-chip-3" className="sp-code-chip">
                  <rect x="-52" y="-12" width="104" height="24" rx="12" fill="#ffffff" stroke="rgba(17,17,17,0.14)" />
                  <circle cx="-40" cy="0" r="3" fill="#ff4800" />
                  <text x="-31" y="3.5" fontSize="9.2" fontFamily="Geist Mono, monospace" fill="#111111">
                    chain: valid
                  </text>
                </g>

                {/* ── MERGED SKILLPROOF CARD (generous 256×114 box — zero overflow!) ── */}
                <g id="sp-card">
                  {/* Expanding orange ripple ring on stamp impact */}
                  <rect
                    id="sp-ripple-ring"
                    x="102"
                    y="16"
                    width="256"
                    height="114"
                    rx="20"
                    fill="none"
                    stroke="#ff4800"
                    strokeWidth="2"
                  />

                  {/* Crisp card body */}
                  <rect
                    x="102"
                    y="16"
                    width="256"
                    height="114"
                    rx="20"
                    fill="#ffffff"
                    stroke="rgba(17,17,17,0.12)"
                    strokeWidth="1.2"
                    filter="url(#sp-card-elev)"
                  />

                  {/* Eyebrow */}
                  <text
                    x="122"
                    y="40"
                    fontSize="8.5"
                    fontFamily="Geist Mono, monospace"
                    letterSpacing="0.08em"
                    fill="#777777"
                  >
                    SKILLPROOF · ED25519
                  </text>

                  {/* Title (leaves clean clearance on right for the stamped seal) */}
                  <text
                    x="122"
                    y="67"
                    fontSize="16"
                    fontWeight="600"
                    fontFamily="Bricolage Grotesque, Geist, sans-serif"
                    fill="#111111"
                  >
                    Python APIs &amp; SQL
                  </text>

                  {/* Compact subtitle strictly inside card bounds */}
                  <text
                    x="122"
                    y="87"
                    fontSize="10.5"
                    fontFamily="Geist, sans-serif"
                    fill="#666666"
                  >
                    6 sessions · identity hidden
                  </text>

                  {/* Verified pill */}
                  <g id="sp-verified-pill">
                    <rect
                      x="122"
                      y="98"
                      width="78"
                      height="20"
                      rx="10"
                      fill="rgba(21,128,61,0.1)"
                      stroke="rgba(21,128,61,0.34)"
                      strokeWidth="1"
                    />
                    <path
                      id="sp-verified-check"
                      d="M132 108.2L135 111.2L140.5 105.2"
                      stroke="#15803d"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                    <text
                      x="145"
                      y="111.5"
                      fontSize="9.8"
                      fontWeight="500"
                      fontFamily="Geist, sans-serif"
                      fill="#166534"
                    >
                      Verified
                    </text>
                  </g>

                  {/* Permanent ink seal mark left behind by the 3D hand stamp */}
                  <g id="sp-ink-mark">
                    <circle cx="322" cy="58" r="20" fill="#ff4800" />
                    <circle
                      cx="322"
                      cy="58"
                      r="15.5"
                      fill="none"
                      stroke="rgba(255,255,255,0.55)"
                      strokeWidth="1.2"
                      strokeDasharray="2.5 2.5"
                    />
                    <path
                      id="sp-ink-check"
                      d="M314.5 58.3L319.5 63.3L329.5 53.3"
                      stroke="#ffffff"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  </g>

                  {/* Soft stamp shadow right on the card corner */}
                  <ellipse
                    id="sp-stamp-shadow"
                    cx="322"
                    cy="62"
                    rx="24"
                    ry="9"
                    fill="rgba(17,17,17,0.32)"
                  />

                  {/* 3D wooden hand stamp (drops, squashes, lifts & vanishes) */}
                  <g id="sp-stamp-3d">
                    {/* Rubber ink base pad */}
                    <rect x="299" y="48" width="46" height="12" rx="4" fill="#ff4800" />
                    <rect x="299" y="43" width="46" height="9" rx="3" fill="#2a2b2e" />
                    {/* Brass ferrule collar */}
                    <rect x="311" y="34" width="22" height="11" rx="2" fill="url(#sp-brass)" />
                    {/* Turned walnut handle */}
                    <path
                      d="M315 34C315 24 307 18 307 10C307 2 314 -4 322 -4C330 -4 337 2 337 10C337 18 329 24 329 34Z"
                      fill="url(#sp-wood)"
                    />
                    {/* Specular wood highlight */}
                    <path
                      d="M315 8C315 4 318 0 321 -1"
                      stroke="rgba(255,255,255,0.28)"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </g>
                </g>
              </svg>
            </div>

            {/* Black pill button directly below the illustration */}
            <div className="sp-hero-cta mt-2">
              <Link to="/verify?tab=dashboard" className="sp-pill-primary px-8">
                Create my skill card
              </Link>
            </div>
          </div>

          {/* ── COLUMN 3: Right copy ── */}
          <div className="sp-right-col lg:px-7 xl:px-9 lg:py-8 space-y-3 order-3">
            <p className="text-[15.5px] font-semibold leading-[1.38] text-[#111111]">
              Anyone can write
              <br />
              &ldquo;I know Python.&rdquo;
              <br />
              <span className="text-[#ff4800]">Now show it.</span>
            </p>
            <p className="text-[14.5px] leading-[1.55] text-[#555555] max-w-[32ch]">
              SkillProof checks your real work sessions and turns them into a signed card an
              employer can verify in under 60 seconds.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
