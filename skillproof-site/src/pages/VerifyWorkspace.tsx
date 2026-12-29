import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  BarChart3,
  Code2,
  Cpu,
  GitBranch,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { LogoVariationB } from '../components/LogoMarks'
import type { PersonaType } from '../lib/types'
import { VerifyTab } from '../components/workspace/VerifyTab'
import { WithRingsTab } from '../components/workspace/WithRingsTab'
import { WithoutRingsTab } from '../components/workspace/WithoutRingsTab'
import { LiveChallengeTab } from '../components/workspace/LiveChallengeTab'
import { DashboardTab } from '../components/workspace/DashboardTab'
import { ReviewQueueTab } from '../components/workspace/ReviewQueueTab'
import { ResultsTab } from '../components/workspace/ResultsTab'

type TabKey = 'verify' | 'with-rings' | 'without-rings' | 'challenge' | 'dashboard' | 'review' | 'results'

const PRIMARY_TABS: { key: TabKey; label: string; icon: typeof ShieldCheck }[] = [
  { key: 'with-rings', label: 'With Rings', icon: Cpu },
  { key: 'without-rings', label: 'Without Rings', icon: GitBranch },
  { key: 'verify', label: 'Check a card', icon: ShieldCheck },
]

const SECONDARY_TABS: { key: TabKey; label: string; icon: typeof Lock }[] = [
  { key: 'dashboard', label: 'My Dashboard', icon: Lock },
  { key: 'challenge', label: 'Live Challenge', icon: Code2 },
  { key: 'review', label: 'Review Queue', icon: UserCheck },
  { key: 'results', label: 'Demo Results', icon: BarChart3 },
]

const ALL_KEYS: TabKey[] = ['verify', 'with-rings', 'without-rings', 'challenge', 'dashboard', 'review', 'results']

export function VerifyWorkspace() {
  const { externalReviewItems } = useApp()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = (searchParams.get('tab') as TabKey) || 'verify'
  const activeTab: TabKey = ALL_KEYS.includes(rawTab) ? rawTab : 'verify'

  const setTab = (tab: TabKey, extra?: Record<string, string>) => {
    const next = new URLSearchParams(searchParams)
    next.set('tab', tab)
    if (extra) {
      for (const [k, v] of Object.entries(extra)) next.set(k, v)
    }
    setSearchParams(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const openPersona = (p: PersonaType) => {
    setTab('verify', { persona: p })
  }

  return (
    <div className="min-h-screen bg-[#fafafa] text-[#111111] flex flex-col">
      {/* Top Bar matching homepage exactly */}
      <header className="sticky top-0 z-40 h-16 bg-[#fafafa]/95 backdrop-blur-md border-b border-black/10 px-5 md:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-[13px] text-[#555] hover:text-[#111111] transition-colors shrink-0"
          >
            <ArrowLeft size={15} />
            <span className="hidden sm:inline">Back to site</span>
          </Link>
          <span className="h-4 w-px bg-black/15 shrink-0" aria-hidden="true" />
          <Link
            to="/"
            className="inline-flex items-center gap-2 font-display text-[18px] font-semibold tracking-[-0.03em] text-[#111111] shrink-0"
          >
            <LogoVariationB size={24} />
            <span>
              SkillProof<span className="text-[#ff4800]">.</span>
            </span>
          </Link>
          <span className="hidden md:inline font-mono text-[11px] text-[#6e6e6e]">
            Verify my work
          </span>
        </div>

        <button
          type="button"
          onClick={() => setTab('verify')}
          className="sp-pill-primary min-h-[36px] px-4 text-[12px] shrink-0"
        >
          Check a card
        </button>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-[240px] shrink-0 border-r border-black/10 bg-[#f6f6f3] p-5 flex-col justify-between sticky top-16 h-[calc(100vh-4rem)]">
          <div className="space-y-6">
            <div className="space-y-1">
              <p className="px-3 pb-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#777]">
                Verify my work
              </p>
              {PRIMARY_TABS.map((tab) => {
                const Icon = tab.icon
                const active = activeTab === tab.key
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setTab(tab.key)}
                    className={`w-full flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-[13.5px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#111111] text-white'
                        : 'text-[#555555] hover:bg-black/[0.05] hover:text-[#111111]'
                    }`}
                  >
                    <Icon size={16} className={active ? 'text-[#ff4800]' : 'text-[#888888]'} />
                    {tab.label}
                  </button>
                )
              })}
            </div>

            <div className="space-y-1 pt-4 border-t border-black/10">
              <p className="px-3 pb-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#777]">
                Workspace
              </p>
              {SECONDARY_TABS.map((tab) => {
                const Icon = tab.icon
                const active = activeTab === tab.key
                const badge = tab.key === 'review' ? externalReviewItems.length : 0
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setTab(tab.key)}
                    className={`w-full flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-[13.5px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#111111] text-white'
                        : 'text-[#555555] hover:bg-black/[0.05] hover:text-[#111111]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon size={16} className={active ? 'text-[#ff4800]' : 'text-[#888888]'} />
                      {tab.label}
                    </span>
                    {badge > 0 && (
                      <span className="rounded-full bg-[#ff4800] px-2 py-0.5 font-mono text-[10px] font-medium text-white">
                        {badge}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-black/10 bg-white p-4 space-y-1.5 text-[11.5px]">
            <p className="font-mono font-medium text-[#111111]">Privacy-first</p>
            <p className="text-[#666] leading-snug">
              No API keys in browser code. Name and college stay hidden by default across all tabs.
            </p>
          </div>
        </aside>

        {/* Main Content Stage */}
        <main className="flex-1 min-w-0 px-5 md:px-10 py-6 md:py-9 max-w-[1220px] mx-auto w-full space-y-6">
          {/* Prominent 3-tab primary bar matching homepage pills */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/12 pb-5">
            <div
              className="inline-flex flex-wrap gap-1.5 rounded-full border border-black/12 bg-white p-1"
              role="tablist"
              aria-label="Verify my work modes"
            >
              {PRIMARY_TABS.map((tab) => {
                const Icon = tab.icon
                const active = activeTab === tab.key
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(tab.key)}
                    className={`inline-flex items-center gap-1.5 min-h-[38px] rounded-full px-4 text-[13px] font-medium transition-colors cursor-pointer ${
                      active ? 'bg-[#111111] text-white' : 'text-[#555] hover:text-[#111111]'
                    }`}
                  >
                    <Icon size={14} className={active ? 'text-[#ff4800]' : 'text-[#888]'} />
                    {tab.label}
                  </button>
                )
              })}
            </div>

            {/* Compact secondary mobile tabs */}
            <div className="flex lg:hidden flex-wrap gap-1.5">
              {SECONDARY_TABS.map((tab) => {
                const active = activeTab === tab.key
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setTab(tab.key)}
                    className={`min-h-[34px] rounded-full px-3 text-[12px] font-medium cursor-pointer ${
                      active
                        ? 'bg-[#ff4800] text-white'
                        : 'border border-black/12 bg-white text-[#555]'
                    }`}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>
          </div>

          {activeTab === 'verify' && <VerifyTab onGoDashboard={() => setTab('dashboard')} />}
          {activeTab === 'with-rings' && <WithRingsTab />}
          {activeTab === 'without-rings' && (
            <WithoutRingsTab onOpenReviewQueue={() => setTab('review')} />
          )}
          {activeTab === 'dashboard' && <DashboardTab />}
          {activeTab === 'challenge' && <LiveChallengeTab />}
          {activeTab === 'review' && <ReviewQueueTab />}
          {activeTab === 'results' && <ResultsTab onOpenPersona={openPersona} />}
        </main>
      </div>
    </div>
  )
}
