# SkillProof — RP-4: Proof of Work

Verified, privacy-first skill records built from real work. Built for **GDG DIT × Incursion 2027 (RP-4: Rogue Protocol — Proof of Work)**.

## Live Deployment

- **Frontend (Vercel):** https://skillproof-site.vercel.app (proxies `/api/*` to the persistent Modal backend)
- **Backend API (Modal):** https://yashrajghadage9898--skillproof-web.us-east.modal.run/api/health
- **Repository:** https://github.com/DarkxLucifer/Incursion

## Repository Layout

- `skillproof-site/` — Active React 19 + TypeScript + Vite + Tailwind CSS + GSAP + Framer Motion web app (`/` landing page and `/verify` workspace).
- `backend/` — FastAPI + SQLite + PyNaCl (Ed25519) + `pdfplumber` + `python-docx` backend API.
- `modal_app.py` — Single-origin Modal deployment serving both `/api/*` and the built `skillproof-site/dist` SPA with a persistent SQLite volume.
- `src/` — Earlier standalone frontend prototype (kept for reference).

## What Works Today

- **Check a card (PyNaCl Ed25519):** Verify by Card ID, QR link, or uploaded JSON bundle. Editing any field fails real Ed25519 verification as `Changed`. Name, college, email, and phone are hidden by default and only revealed via a scoped single-employer share link.
- **Consent & Resume Upload:** Per-source explicit consent (`403` without consent, revoke & delete wipes DB + disk), PDF/DOCX upload (≤5 MB, magic-byte validation), PII redaction, live background job status, and editable claims.
- **Without Rings:** Server-side public GitHub repo analysis (ownership check, commit frequency & messages vs. diffs, bursts/forks/CI), safe non-executing Project ZIP inspection (zip-slip/bomb protected), and **Winnowing token fingerprinting** copy detection with side-by-side matching lines.
- **Live Challenge & Review Queue:** Timed skill-matched coding task with server-timestamped edit/paste telemetry, explain-your-code prompts, isolated network-off Docker sandbox (honestly reports `Not checked` when Docker is unavailable), and persistent SQLite human review queue requiring a reviewer note.
- **With Rings (Simulated):** Pluggable adapter running `Genuine`, `Padded`, `Scripted`, and `Borderline` simulated work sessions through the same real backend checks, privacy filter, review queue, and Ed25519 signing pipeline. Clearly labeled as simulated because Rings desktop access is not yet available.

## Local Development

### Backend (using `uv`)
```bash
cd backend
cp .env.example .env
# Set a 64-hex-char ED25519_PRIVATE_KEY_HEX in backend/.env
uv run uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### Frontend
```bash
cd skillproof-site
npm install
npm run dev -- --port 5175
```

## Deploy to Modal

```bash
cd skillproof-site && npm run build && cd ..
modal secret create skillproof-secrets ED25519_PRIVATE_KEY_HEX=<your-64-hex-seed> ISSUER_NAME="SkillProof Verification Authority"
modal deploy modal_app.py
```

## Honest Limitations

A digital signature proves only that a record has not changed since signing and who signed it. It does not prove skill mastery, unaided authorship, or that an employer will not forward revealed fields. Simulated Rings sessions are explicitly marked `Simulated`.
