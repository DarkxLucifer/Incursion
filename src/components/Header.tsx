import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'

const NAV_LINKS = [
  { label: 'How it works', to: '/how-it-works' },
  { label: 'Verify a card', to: '/verify' },
  { label: 'Limits', to: '/how-it-works#limits' },
  { label: 'About', to: '/results' },
]

export function Header() {
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  const isHome = location.pathname === '/'
  const solid = scrolled || !isHome || mobileOpen

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 h-16 transition-colors duration-200 ${
        solid
          ? 'bg-[#fafafa]/95 backdrop-blur-sm border-b border-black/10'
          : 'bg-transparent border-b border-transparent'
      }`}
    >
      <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between px-6">
        {/* Own geometric SkillProof wordmark & seal logo */}
        <Link
          to="/"
          className="flex items-center gap-2.5 text-[18px] font-medium tracking-[-0.03em] text-black font-display"
          aria-label="SkillProof home"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="24" height="24" rx="7" fill="#000000" />
            <rect x="4" y="4" width="16" height="16" rx="4" stroke="#ff4800" strokeWidth="1.5" />
            <path
              d="M8.5 12.2L10.9 14.6L15.6 9.6"
              stroke="#fafafa"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>SkillProof</span>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-8">
          {NAV_LINKS.map((item) => {
            const active = location.pathname === item.to
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`text-[13px] transition-colors ${
                  active
                    ? 'text-black font-medium'
                    : 'text-[#6e6e6e] hover:text-black'
                }`}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        {/* Desktop CTA */}
        <div className="hidden md:flex items-center gap-3">
          <Link to="/verify" className="hp-btn-primary">
            Verify a card
          </Link>
        </div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          className="md:hidden inline-flex h-11 w-11 items-center justify-center rounded-full border border-black/15 text-black"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {/* Full-screen Mobile Overlay Menu */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 top-16 bg-[#fafafa] px-6 py-10 flex flex-col justify-between">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-6">
            <Link
              to="/"
              className="font-display text-[32px] font-medium tracking-[-0.03em] text-black"
            >
              Home
            </Link>
            {NAV_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="font-display text-[32px] font-medium tracking-[-0.03em] text-black"
              >
                {item.label}
              </Link>
            ))}
            <Link
              to="/verify"
              className="font-display text-[32px] font-medium tracking-[-0.03em] text-[#ff4000]"
            >
              Verify a card
            </Link>
          </nav>

          <p className="text-[13px] text-[#6e6e6e]">
            Demo signing · Synthetic sample data · Privacy-first by default.
          </p>
        </div>
      )}
    </header>
  )
}
