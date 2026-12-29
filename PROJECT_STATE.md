# SkillProof — Project State & Memory File

**Project Path:** `D:\project\aiml prime\project\Incursion`
**Problem Statement:** RP-4 Rogue Protocol — Proof of Work (GDG DIT × Incursion 2027, Sponsored by Rings)
**Last Updated:** 2026-12-27

## Stack
- React 19 + TypeScript + Vite 8 + Tailwind CSS v4 (`@tailwindcss/vite`)
- Routing: `react-router-dom` v7
- Crypto: `@noble/ed25519` v3 (real in-browser Ed25519 demo signing & verification) + Web Crypto `SHA-256` salted commitments
- QR Codes: `qrcode.react` (`QRCodeSVG`)
- Icons: `lucide-react`

## Design Tokens (humbleops.com-inspired)
- Page background: `#fafafa`
- Card surface: `#fdfef8` (`border-radius: 30px`, no shadows, subtle hairline border)
- Accent: `#ff4800` (vermilion dot accents, comparison highlight column, flagged states)
- Secondary accent: `#60a8c0` (slate-blue verified/accepted states)
- Muted surfaces/borders: `#f0f0f0`, `#c0c0c0`, `#909090`
- Fonts: `Bricolage Grotesque` (headings) + `Inter` (body)
- Assets in `public/assets/`: `hero-visual.jpg`, `brand-asset.jpg`, `feature-verification.jpg`

## Pages Built
1. `/` — `src/pages/HomePage.tsx` (Hero with ambient pure-code loop, sample card window, Collect/Check/Share trio, alternating feature rows, comparison matrix, final CTA)
2. `/verify` — `src/pages/VerifyPage.tsx` (Real Ed25519 verification banner, persona switcher, live "Edit this card" tamper button, selective disclosure commitment verification, QR code, English/Hindi switch, Proves vs. Does not prove)
3. `/dashboard` — `src/pages/DashboardPage.tsx` (Explicit consent gate, session selection, hide/show name & college toggles, one-employer share link generator)
4. `/review` — `src/pages/ReviewQueuePage.tsx` (Borderline sessions with reasons, sanitized event timeline, Approve/Reject with required note synced to Verify page)
5. `/how-it-works` — `src/pages/HowItWorksPage.tsx` (Flow, High/Medium/Low trust levels, anti-gaming rules table, honest signature limitations)
6. `/results` — `src/pages/DemoResultsPage.tsx` (Live metrics calculated from sample data: Accuracy, False Positives, Verification Time, Fields Disclosed + side-by-side personas)

## Key Core Modules
- `src/lib/types.ts` — Domain models
- `src/lib/crypto.ts` — Canonical JSON, SHA-256 salted commitments, `@noble/ed25519` keygen/sign/verify
- `src/lib/validation.ts` — Deterministic anti-gaming rules + `computeMetrics`
- `src/data/sampleData.ts` — 4 personas (`genuine`, `padded`, `scripted`, `borderline`), 16 synthetic sessions, bilingual EN/HI summaries & limitations
- `src/context/AppContext.tsx` — App state, in-browser signing, reviewer decisions, scoped employer share grants

## Honest Limitations Always Stated
- Synthetic sample data & client-side demo Ed25519 signing.
- Signing proves integrity and signer only — NOT skill mastery, unaided authorship, or post-reveal confidentiality.
- Name and college are hidden by default and excluded from shared payloads.
