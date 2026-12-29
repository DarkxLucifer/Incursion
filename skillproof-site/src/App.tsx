import { useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AppProvider } from './context/AppContext'
import { Header } from './components/Header'
import { HeroSection } from './components/HeroSection'
import { DemoVideo } from './components/DemoVideo'
import { MeetSkillProof } from './components/MeetSkillProof'
import { WorkflowCarousel } from './components/WorkflowCarousel'
import { JourneyBand } from './components/JourneyBand'
import { ComparisonStack } from './components/ComparisonStack'
import { LimitsAndTrustSection } from './components/LimitsAndTrustSection'
import { FooterSection } from './components/FooterSection'
import { VerifyWorkspace } from './pages/VerifyWorkspace'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

function LandingPage() {
  return (
    <div className="min-h-screen bg-[#fafafa] text-[#111111]">
      <Header />
      <main>
        <HeroSection />
        <DemoVideo />
        <MeetSkillProof />
        <WorkflowCarousel />
        <JourneyBand />
        <ComparisonStack />
        <LimitsAndTrustSection />
      </main>
      <FooterSection />
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/verify" element={<VerifyWorkspace />} />
          <Route path="*" element={<LandingPage />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  )
}
