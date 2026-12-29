import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LogoVariationB } from './LogoMarks'

const EASE = [0.22, 1, 0.36, 1] as const

const NAV = [
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Verify a card', href: '/verify', isRoute: true },
  { label: 'Limits', href: '#limits' },
  { label: 'About', href: '#meet' },
]

export function Header() {
  const reduced = useReducedMotion()
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <motion.header
      initial={reduced ? false : { opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0, ease: EASE }}
      className={`fixed top-0 left-0 right-0 z-50 h-16 transition-colors duration-200 ${
        scrolled
          ? 'bg-[#fafafa]/95 backdrop-blur-md border-b border-black/10'
          : 'bg-transparent border-b border-transparent'
      }`}
    >
      <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between px-6 md:px-10">
        {/* Wordmark without the old checkbox icon; presses down like a stamp on load.
            Custom interlocking "S" mark awaits selection from the 3 variations shown. */}
        <motion.a
          href="#hero"
          initial={reduced ? false : { y: -12, scale: 1.08, opacity: 0 }}
          animate={
            reduced
              ? { y: 0, scale: 1, opacity: 1 }
              : {
                  y: [-12, 2, -0.5, 0],
                  scale: [1.08, 0.94, 1.02, 1],
                  opacity: [0, 1, 1, 1],
                }
          }
          transition={
            reduced
              ? { duration: 0 }
              : { duration: 0.52, delay: 0.08, times: [0, 0.5, 0.78, 1], ease: EASE }
          }
          className="inline-flex items-center gap-2.5 font-display text-[19px] font-semibold tracking-[-0.035em] text-[#111111] origin-center"
          aria-label="SkillProof home"
        >
          <LogoVariationB size={26} />
          <span>
            SkillProof<span className="text-[#ff4800]">.</span>
          </span>
        </motion.a>

        {/* Minimal centered nav */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-9">
          {NAV.map((item) =>
            item.isRoute ? (
              <Link
                key={item.label}
                to={item.href}
                className="text-[13px] font-normal text-[#111111]/60 hover:text-[#111111] transition-colors"
              >
                {item.label}
              </Link>
            ) : (
              <a
                key={item.label}
                href={item.href}
                className="text-[13px] font-normal text-[#111111]/60 hover:text-[#111111] transition-colors"
              >
                {item.label}
              </a>
            ),
          )}
        </nav>

        {/* Right pill CTA */}
        <Link to="/verify" className="sp-pill-primary min-h-[38px] px-5 text-[12.5px]">
          Verify a card
        </Link>
      </div>
    </motion.header>
  )
}
