# SkillProof — Verified, Privacy-First Proof of Work

> **Show your work, not just your college.**
>
> Built for **GDG DIT × Incursion 2027 · RP-4: Rogue Protocol — Proof of Work** (Sponsored by Rings · The Painsparc Company).

SkillProof is a full-stack verification agent that turns **consented real work sessions and code artifacts** into a **cryptographically signed skill card** an employer can verify in under 60 seconds—while keeping personal identity (**name, college, email, and phone**) hidden until the candidate chooses to reveal it to a specific employer.

---

## Live Deployment & Links

| Resource | URL |
| :--- | :--- |
| **Live Web App (Vercel)** | https://skillproof-site.vercel.app |
| **Verification Workspace** | https://skillproof-site.vercel.app/verify |
| **Backend Health API (proxied)** | https://skillproof-site.vercel.app/api/health |
| **Backend API (Modal)** | https://yashrajghadage9898--skillproof-web.us-east.modal.run |
| **Modal Deployment Dashboard** | https://modal.com/apps/yashrajghadage9898/main/deployed/skillproof |
| **GitHub Repository** | https://github.com/DarkxLucifer/Incursion |

---

## Problem Statement & Design Principles

Traditional hiring relies on résumés, college names, and self-reported portfolios—signals that disadvantage capable candidates from lesser-known colleges and are increasingly easy to fabricate with AI.

SkillProof addresses this with **five non-negotiable engineering rules**:

1. **Consent before collection** — Nothing runs until the user grants per-source consent. Revoking consent deletes stored database records and uploaded files.
2. **Privacy by default** — Name, college, email, and phone are redacted during parsing and **excluded** from signed payloads using salted SHA-256 commitments.
3. **Rule-based honesty, never black-box accusations** — Every check reports `Pass`, `Warning`, or `Not checked` with evidence and a plain explanation. No made-up trust percentages, and no person is ever labeled a cheater from one signal.
4. **Human-in-the-loop for uncertain cases** — Borderline or conflicting evidence is routed to a persistent SQLite review queue requiring a written reviewer note.
5. **Explicit honesty about limits** — Simulated inputs are always labeled `Simulated`, unrunnable checks return `Not checked` with the reason, and every verification screen states what signing **proves** and **does not prove** in both **English and Hindi**.

---

## System Architecture

```mermaid
flowchart LR
    U["Candidate / Reviewer / Employer"] --> V["Vercel Edge CDN (React + Vite SPA)"]
    V -->|"GET /, /verify"| SPA["Static Assets & Router"]
    V -->|"Rewrite /api/*"| M["Modal Container (FastAPI, max_containers=1)"]

    subgraph Backend["SkillProof Backend (FastAPI)"]
        C["Consent Gate"]
        R["Resume Parser (pdfplumber / python-docx)"]
        GH["GitHub REST Analyzer"]
        Z["Safe ZIP Inspector"]
        W["Winnowing Copy Detector"]
        LC["Live Challenge & Hash-Chained Telemetry"]
        RA["Rings Adapter (Simulated)"]
        RQ["Human Review Queue"]
        SG["PyNaCl Ed25519 Signer & Salted Commitments"]
    end

    M --> C
    C --> R
    C --> GH
    C --> Z
    C --> LC
    C --> RA
    GH --> W
    Z --> W
    R --> RQ
    GH --> RQ
    Z --> RQ
    LC --> RQ
    RA --> RQ
    RQ --> SG
    SG --> DB["SQLite on Modal Persistent Volume (/data/skillproof.db)"]
    R --> FS["Uploads Volume (/data/uploads)"]
```

### Why Vercel + Modal (Single Origin)
- **Vercel** serves the React/Vite landing page and workspace globally with instant CDN caching and automatic deploys from GitHub `main`.
- **Modal** runs the FastAPI backend with a persistent `modal.Volume` (`skillproof-data`) and `max_containers=1`, so SQLite records and uploaded files survive cold starts and remain consistent across requests (unlike ephemeral serverless `/tmp` storage).
- **Zero CORS complexity:** `vercel.json` transparently rewrites `/api/(.*)` to Modal, so the browser interacts with one origin: `https://skillproof-site.vercel.app`.
- **Scale-to-zero billing:** Modal uses `min_containers=0` (CPU-only, no GPU), stopping compute charges when idle.

---

## End-to-End Workflow

```mermaid
sequenceDiagram
    actor User as Candidate
    participant App as SkillProof UI
    participant API as FastAPI Backend
    actor Rev as Human Reviewer
    actor Emp as Employer

    User->>App: 1. Grant per-source consent
    App->>API: POST /api/consents
    User->>App: 2. Upload resume / add GitHub / ZIP / Live Challenge / Rings demo
    App->>API: Collect evidence & run deterministic checks
    API->>API: Redact PII + Winnowing + hash chain + rule-based verdict
    alt Borderline or conflicting signals
        API->>Rev: Route to persistent Review Queue (reviews table)
        Rev->>API: Approve / Reject with required note
    end
    API->>API: 3. Sign canonical JSON with PyNaCl Ed25519 + salted PII commitments
    User->>App: 4. Optional: create single-employer share link
    App->>API: POST /api/share-links (disclosed_fields only)
    Emp->>App: 5. Scan QR / enter Card ID / upload JSON
    App->>API: POST /api/verify-card
    API-->>Emp: Genuine or Changed + evidence + EN/HI limits (in <1 ms crypto verify)
```

### Workspace Navigation Flow (`/verify`)
- **Primary tabs:** `With Rings` → `Without Rings` → `Check a card`
- **Workspace tools:** `My Dashboard` (consent, resume upload, editable claims), `Live Challenge`, `Review Queue`, `Demo Results`

---

## Core Techniques & Methods

### 1. Cryptographic Signing & Tamper Detection (`backend/signing.py`)
- **Algorithm:** **Ed25519** digital signatures via **PyNaCl** (`nacl.signing.SigningKey` / `VerifyKey`).
- **Canonicalization:** Payloads are serialized as deterministic canonical JSON (`sort_keys=True`, compact separators `(`, `, `:`)`, `ensure_ascii=False`) and hashed with **SHA-256** prior to signing.
- **Key management:** 32-byte (64-hex-char) Ed25519 seed loaded strictly from `backend/.env` locally or **Modal Secret `skillproof-secrets`** in production.
- **Zero-trust JSON verification:** When an employer uploads a JSON card bundle to `POST /api/verify-card`, verification **always** checks against the server's trusted issuer public key—never trusting a public key embedded inside the uploaded file. Modifying even a single character invalidates the signature and returns `Changed`.

### 2. Selective Disclosure of Personal Data (`backend/main.py`, `backend/signing.py`)
Inspired by **SD-JWT** commitments:
- Raw identity fields (`name`, `college`, `email`, `phone`) are **never written into the signed card payload**.
- Instead, each non-empty field is bound using a **salted SHA-256 commitment**:
  ```text
  commitment = SHA-256(value + "|" + random_16_byte_hex_salt)
  ```
- Private values and salts are stored separately in `private_salts_json` in SQLite.
- When a candidate creates a scoped link (`POST /api/share-links`) for a single employer specifying `disclosed_fields`, only those fields are revealed and verified against their signed commitments; all other identity fields remain hidden.

### 3. Per-Source Consent & Right to Revoke/Delete (`backend/phase2_routes.py`)
- Every source (`resume`, `github`, `zip`, `challenge`, `rings`) requires explicit opt-in (`POST /api/consents`).
- Protected endpoints reject requests with **`403 Forbidden`** if consent has not been granted or was revoked.
- `DELETE /api/consents/{user_id}/{source}` revokes consent and permanently removes associated database rows (`uploads`, `evidence`) and files on disk, while recording the action in `audit_log`.

### 4. Resume Parsing, PII Redaction & Async Job Tracking (`backend/resume_parser.py`)
- **Accepted formats:** PDF (`pdfplumber`, bounded to **15 pages**) and DOCX (`python-docx`, paragraphs + up to 10 tables).
- **Upload guards:** Strict **5 MB** limit and extension/magic-byte validation.
- **PII redaction:** Regex-based stripping for emails, international & Indian phone formats (including 5+5 mobile formats like `+91 98765 43210`), college/university patterns, and detected header names before generating claims.
- **Prompt-injection hygiene:** Resume and repository text are treated strictly as **untrusted data**, never as instructions to any model.
- **Real background processing:** FastAPI `BackgroundTasks` updates step-by-step progress and logs in the `jobs` table, polled live by the frontend via `GET /api/jobs/{job_id}`.
- **Human correction:** Candidates can review and edit extracted skill/project claims via `PUT /api/resumes/{upload_id}/claims`.

### 5. Public GitHub Repository Analysis (`backend/phase3_routes.py`)
- **Ownership verification:** Generates a one-time token (`SKILLPROOF-XXXXXX`) for the user to place in `README.md` or `.skillproof-verify` to prove write control.
- **Commit history & authorship share:** Flags when the claimed user authored `< 20%` of sampled recent commits.
- **Commit message quality vs. diffs:** Counts vague commit messages and flags message-vs-diff mismatches (warns if mismatches occur or vague ratio `>= 40%`).
- **Sudden large upload detection:** Warns when sampled additions are `>= 400` lines and a single commit accounts for `>= 85%` of total additions (across `>= 2` sampled commits).
- **Fork & CI/test checks:** Flags forked repositories and inspects GitHub Actions run status and test file presence (`test/`, `tests/`, `__tests__/`, `*.test.*`, `*.spec.*`, `test_*.py`).
- **Graceful API handling:** Uses server-side `httpx` (optional `GITHUB_TOKEN` from `.env`), never exposing API keys to the browser.

### 6. Copy Detection via Winnowing Token Fingerprinting (`backend/winnowing.py`)
Detects copied code even after whitespace changes, comment edits, or minor formatting differences:
- **Noise filtering:** Automatically ignores `node_modules/`, `dist/`, `build/`, `.venv/`, `__pycache__/`, `.git/`, lockfiles, minified bundles (`*.min.js/css`), licenses, and binary assets.
- **Tokenization:** Strips single-line (`//`, `#`) and block (`/* ... */`) comments, then normalizes identifiers, numbers, and operators to lowercase tokens paired with 1-indexed line numbers.
- **Fingerprinting algorithm:** Rolling **`k = 5`** token k-grams hashed with SHA-1 (12-hex prefix) across sliding windows of **`w = 4`**, selecting the **rightmost minimum** hash per standard Winnowing.
- **Cross-comparison:** Compares uploaded/repo code against both **user-provided reference repositories** and **other submissions stored in SQLite**, returning exact **side-by-side matching line snippets** and similarity scores.
- **Escalation rule:** Maximum similarity **`>= 0.5`** triggers a serious flag for review rather than an automated accusation.

### 7. Safe Non-Executing Project ZIP Inspection (`backend/zip_checker.py`)
Inspects uploaded project archives purely as static bytes—**uploaded code is never executed on the server**:
- **Zip-slip protection:** Rejects path traversal (`..`), leading `/` or `\`, and Windows drive prefixes (`C:\`).
- **Symlink rejection:** Checks POSIX mode bits (`stat.S_IFLNK`).
- **Zip-bomb & resource caps:** Max **10 MB** compressed, **30 MB** total uncompressed, **2 MB** per single file, and **500** archive entries.
- **Static checks:** Counts placeholder/unfinished markers (`TODO`, `FIXME`, `NotImplementedError`, `lorem ipsum`, `coming soon`, `pass #`), maps dependencies, and checks README technology claims against actual project files using extension aliases (e.g., `python` ↔ `.py`, `typescript` ↔ `.ts/.tsx`, `docker` ↔ `Dockerfile`, `pytest` ↔ `test_`).

### 8. Live Coding Challenge & Isolated Sandbox (`backend/phase4_routes.py`)
- **Skill-matched timed tasks:** Built-in `python` and `sql` challenges (600 s limit).
- **Hash-chained telemetry:** Every `edit` and `paste` event sent to `POST /api/challenge/event` is server-timestamped and chained via **SHA-256** (`prev_hash` → `event_hash`).
- **Explain-your-code prompts:** Auto-generates questions referencing the candidate's own stored files for reviewer judgment.
- **Isolated Docker sandbox:** Runs tests strictly inside an ephemeral, locked-down container:
  ```bash
  docker run --rm --network none --memory=128m --pids-limit=64 --read-only -v <tmpdir>:/work:ro python:3.12-alpine python -I /work/runner.py
  ```
  with a **15 s timeout**. When Docker is unavailable (e.g., serverless cloud deployment), it **never falls back to host execution** and honestly reports `Not checked` with the reason.

### 9. Human-in-the-Loop Review Queue (`backend/phase4_routes.py`)
- Persists uncertain/flagged items across Rings, GitHub, ZIP, and Live Challenge in the SQLite `reviews` table.
- Reviewers inspect the evidence reason and must provide a **required decision note** when approving or rejecting (`POST /api/reviews/{review_id}/decide` rejects blank notes with `400`).

### 10. Pluggable Rings Adapter — Simulated Pipeline (`backend/rings_adapter.py`, `backend/phase5_routes.py`)
- Defines an abstract `RingsBackendAdapter` interface so a real Rings desktop IPC/API connector can drop in later without changing checks, DB storage, or UI flows.
- Because Rings desktop access is not yet connected, `SimulatedRingsBackendAdapter` provides four test personas (**`Genuine`**, **`Padded`**, **`Scripted`**, **`Borderline`**) labeled clearly as **`Simulated`**.
- Clicking **Allow to view my work session** runs a random simulated session through the **exact same backend pipeline**:
  1. **Privacy filter:** Strips `private` events, `.env` references, and `personal\` paths before storage/checking.
  2. **Event hash-chain check:** Verifies sequential `prev_hash` links from `0000genesis`.
  3. **Timing variance check:** Computes coefficient of variation (CV) of inter-event gaps; flags overly uniform/scripted pacing when **`CV < 0.16`**.
  4. **Session padding check:** Flags when idle gaps represent **`>= 30%`** of kept events.
  5. **Similarity & post-paste review:** Flags high similarity (`>= 80%`) or large pastes followed by real edits/tests (borderline → sent to human review).
  6. **Passing test output check:** Verifies whether at least one test command passed.
  7. **Persistence & signing:** Writes evidence, checks, optional review ticket, and signs a real PyNaCl Ed25519 card (`SP-RNG-*`).

---

## Decision Rules & Verdict Matrix

SkillProof uses transparent, auditable rules rather than opaque AI scores:

| Verdict | Trigger Condition | Action |
| :--- | :--- | :--- |
| **`Strong evidence`** | Required ownership/checks pass, passing test output present, zero serious flags or warnings | Card signed; ready for employer verification |
| **`Needs review`** | Weak or conflicting signals (e.g., idle padding, vague commit messages, large paste followed by real edits) | Card signed with warning status; auto-routed to SQLite Review Queue |
| **`Suspicious`** | Serious objective flag (e.g., broken event hash chain, Winnowing similarity `>= 0.5`, or simulated similarity `>= 0.8`) | Flagged with exact evidence; routed to human review (never auto-called a cheater) |
| **`Not enough evidence`** | Missing sources, unrunnable checks, or no passing output yet | Clearly explains what additional proof is needed |

### Evidence Trust Levels
- **High:** Reproducible output (e.g., isolated sandbox tests or verifier-rerunnable artifacts).
- **Medium:** Consented session events timestamped and hash-chained server-side.
- **Low:** Self-reported résumé text or user-uploaded static logs without corroboration.

---

## Database Schema (SQLite — 10 Tables)

Initialized automatically in `backend/db.py` with `PRAGMA foreign_keys = ON` (`WAL` locally; `DELETE` mode on Modal's single-container volume):

| Table | Purpose |
| :--- | :--- |
| `users` | Candidate handles and optional redacted identity records |
| `consents` | Per-source consent disclosures, grant timestamps, and revocation state |
| `uploads` | Uploaded file metadata, SHA-256 hashes, disk paths, and extracted claims JSON |
| `evidence` | Collected evidence records with `event_hash` and `prev_hash` chain links + `is_simulated` flag |
| `checks` | Individual deterministic check outputs (`Pass` / `Warning` / `Not checked`), claim statuses, and evidence links |
| `reviews` | Human review queue items, trigger reasons, status, and mandatory reviewer notes |
| `cards` | Signed skill cards, canonical payload JSON, SHA-256 digest, Ed25519 signature, and separate `private_salts_json` |
| `share_links` | Single-employer scoped tokens controlling which PII fields are disclosed |
| `audit_log` | Append-only audit trail of consent changes, uploads, card issuance, reviews, and verifications |
| `jobs` | Live background job progress, step states, and logs for async parsing |

---

## API Reference

### Core, Signing & Selective Disclosure (`backend/main.py`)
| Method & Endpoint | Description |
| :--- | :--- |
| `GET /api/health` | Health check, active `signer_key_id`, card count, and audit entry count |
| `GET /api/public-key` | Trusted server Ed25519 public key and issuer metadata |
| `POST /api/cards` | Issue and Ed25519-sign a new card with salted PII commitments |
| `GET /api/cards` / `GET /api/cards/{card_id}` | List or retrieve issued cards (raw PII omitted) |
| `GET /api/cards/{card_id}/export` | Export signed JSON bundle for offline sharing / tamper testing |
| `POST /api/share-links` | Create a single-employer link revealing only selected fields |
| `POST /api/verify-card` | Verify by `card_id`, QR URL, or uploaded JSON bundle (returns `Genuine` / `Changed`, timing in ms, shared vs. hidden fields, EN/HI limits) |
| `GET /api/audit-log` | Inspect recent append-only audit events |

### Consent, Resume & Background Jobs (`backend/phase2_routes.py`)
| Method & Endpoint | Description |
| :--- | :--- |
| `GET /api/consents` | List consent catalog and active state for a user |
| `POST /api/consents` | Grant or update per-source consent |
| `DELETE /api/consents/{user_id}/{source}` | Revoke consent and delete stored DB records + files |
| `POST /api/resumes/upload` | Upload PDF/DOCX (≤5 MB); starts background extraction job |
| `GET /api/jobs/{job_id}` | Poll live step status and logs |
| `GET /api/users/{user_id}/resumes` | Fetch parsed, PII-redacted resumes and claims |
| `PUT /api/resumes/{upload_id}/claims` | Save candidate edits to extracted claims |

### GitHub, ZIP, Winnowing & Claims (`backend/phase3_routes.py`)
| Method & Endpoint | Description |
| :--- | :--- |
| `POST /api/github/analyze` | Analyze public GitHub repo (commits, diffs, forks, CI, Winnowing) |
| `POST /api/zip/analyze` | Safe non-executing ZIP inspection + Winnowing copy check |
| `POST /api/claims/evaluate` | Match résumé claims against collected evidence (`Supported`, `Partly supported`, `No evidence`, `Contradicted`) |

### Live Challenge & Review Queue (`backend/phase4_routes.py`)
| Method & Endpoint | Description |
| :--- | :--- |
| `GET /api/challenge/tasks` | List skill-matched coding challenge tasks |
| `POST /api/challenge/start` | Start timed session for a user |
| `POST /api/challenge/event` | Append hash-chained, server-timestamped `edit`/`paste` event |
| `POST /api/challenge/submit` | Save answers and run isolated Docker sandbox (or `Not checked`) |
| `GET /api/explain-questions` | Generate questions from user's stored files |
| `GET /api/reviews` / `POST /api/reviews` | List or create review queue tickets |
| `POST /api/reviews/{review_id}/decide` | Approve/Reject with required reviewer note |

### Simulated Rings Adapter (`backend/phase5_routes.py`)
| Method & Endpoint | Description |
| :--- | :--- |
| `GET /api/rings/permission-spec` | Permission prompt disclosures, requested fields, and persona list |
| `POST /api/rings/run` | Run consented Rings persona through privacy filter, checks, review routing, and Ed25519 signing |

---

## Repository Structure

```text
Incursion/
├── skillproof-site/          # Active React 19 + TypeScript + Vite 8 + Tailwind v4 frontend
│   ├── src/
│   │   ├── components/       # Landing page (Hero, GSAP illustration, 24s DemoVideo, Carousel, Comparison, Limits)
│   │   ├── components/workspace/  # WithRingsTab, WithoutRingsTab, ResumeQuickUpload,
│   │   │                          # ProjectZipAndClaimsPanel, LiveChallengeTab,
│   │   │                          # ReviewQueueTab, VerifyTab, DashboardTab, ResultsTab
│   │   ├── lib/              # Client helpers, crypto, types, GitHub analyzer, Rings adapter, Web Audio SFX
│   │   └── pages/            # VerifyWorkspace.tsx
│   ├── vercel.json           # Sub-directory Vercel rewrite config
│   └── package.json
├── backend/                  # FastAPI + SQLite + PyNaCl backend
│   ├── main.py               # Core app, signing/verify/share-link/audit routes
│   ├── db.py                 # SQLite schema (10 tables) & helpers
│   ├── signing.py            # PyNaCl Ed25519 + canonical JSON + salted SHA-256 commitments
│   ├── resume_parser.py      # pdfplumber/python-docx extraction & PII redaction
│   ├── winnowing.py          # Token fingerprinting (k=5, w=4) & line-level matching
│   ├── zip_checker.py        # Safe non-executing ZIP inspection
│   ├── rings_adapter.py      # Pluggable Rings adapter (Simulated implementation)
│   ├── phase2_routes.py      # Consent, resume upload, jobs, editable claims
│   ├── phase3_routes.py      # GitHub, ZIP, Winnowing, claim evaluation
│   ├── phase4_routes.py      # Live challenge, Docker sandbox, explain-your-code, review queue
│   ├── phase5_routes.py      # Rings simulation routed through shared pipeline
│   ├── test_phase1.py–5.py   # End-to-end phase verification scripts
│   ├── requirements.txt      # Production Python dependencies
│   └── .env.example          # Environment variable template (secrets never committed)
├── modal_app.py              # Modal ASGI deployment serving FastAPI + persistent SQLite Volume
├── vercel.json               # Root Vercel config building skillproof-site/ and proxying /api/* to Modal
└── src/                      # Earlier standalone frontend prototype (kept for reference)
```

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Framer Motion, GSAP (`MotionPathPlugin`), React Router v7, `lucide-react`, `qrcode.react`, Web Audio API.
- **Design System:** `#fafafa` background, `#111111` ink, `#ff4800` accent, `Bricolage Grotesque` headings, `Geist` body, `Geist Mono` technical labels.
- **Backend:** Python 3.12, FastAPI, Uvicorn, SQLite, PyNaCl (Ed25519), `pdfplumber`, `python-docx`, `httpx`, `python-dotenv`, `python-multipart`.
- **Tooling & Hosting:** `uv` (local Python environment), Vercel (frontend CDN + `/api/*` rewrite), Modal (serverless FastAPI container + persistent Volume + Secrets), Docker (optional isolated Live Challenge runner).

---

## Local Development & Verification

### 1. Backend (using `uv`)
```bash
cd backend
cp .env.example .env
# Generate a 64-hex-char Ed25519 seed and place it in backend/.env as ED25519_PRIVATE_KEY_HEX
uv run uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend
```bash
cd skillproof-site
npm install
npm run dev -- --port 5175
```
`skillproof-site/vite.config.ts` proxies `/api` requests directly to `http://127.0.0.1:8000`.

### 3. Automated Backend Phase Tests
With the backend running locally:
```bash
cd backend
uv run python test_phase1.py   # SQLite schema, PyNaCl signing, verify, tamper failure, share links
uv run python test_phase2.py   # Consent 403/delete, PDF/DOCX validation, PII redaction, job polling
uv run python test_phase3.py   # Zip-slip defense, Winnowing copy detection, GitHub analysis, claims
uv run python test_phase4.py   # Live challenge telemetry, Docker sandbox check, SQLite review queue
uv run python test_phase5.py   # Simulated Rings personas -> shared checks, reviews, signed cards
```

### 4. Production Deployment
```bash
# Build frontend
cd skillproof-site && npm run build && cd ..

# Configure Modal secret (one-time) and deploy backend
modal secret create skillproof-secrets ED25519_PRIVATE_KEY_HEX=<64-hex-seed> ISSUER_NAME="SkillProof Verification Authority"
modal deploy modal_app.py

# Push to main to auto-deploy Vercel (root vercel.json builds skillproof-site/ and proxies /api/*)
git push origin main
```

---

## Honest Limitations & Roadmap

### What a Signature Proves — and Does Not Prove
- **Proves:** The record came from the trusted SkillProof signer and **has not been altered** since signing.
- **Does not prove:** Unaided human authorship, full mastery of a skill, or that an employer will not forward fields disclosed to them.
- **Hindi summary:** *डिजिटल हस्ताक्षर केवल यह सिद्ध करता है कि रिकॉर्ड हस्ताक्षर के बाद बदला नहीं गया है और इसे किसने हस्ताक्षरित किया है। यह कौशल या स्वामित्व (अकेले कार्य करने) का प्रमाण नहीं है।*

### Current Prototype Boundaries
- **With Rings (`Simulated`):** Rings desktop software access is not yet connected; events come from `SimulatedRingsBackendAdapter` behind a pluggable interface while running through the real backend pipeline.
- **Live Challenge Sandbox in Cloud:** Cloud serverless containers do not ship a Docker daemon, so sandbox tests honestly return `Not checked` in the hosted deployment (full isolated execution runs locally when Docker Desktop is active).
- **Demo Results tab:** `ResultsTab.tsx` currently displays client-side sample metrics and is scheduled to switch to live SQLite aggregates.
- **Without Rings GitHub form:** `WithoutRingsTab.tsx` runs an 8-check client-side GitHub preview alongside the backend `/api/github/analyze` & `/api/zip/analyze` Winnowing pipeline.

### Planned Next (Roadmap)
- **Phase 6 — AI-pattern hints (`Weak signal` only):** Flag generic comments, unused imports, style jumps, and large pastes strictly as a weak signal that requests human review—never auto-failing a candidate.
- **Live English & Hindi AI summaries:** Provider-agnostic summary generation via `.env` `AI_API_KEY` with a deterministic offline fallback.
- **Live SQLite-backed Results Dashboard:** Aggregate real verification latency, check outcomes, disclosure counts, and review queue stats.
- **Optional consented Live Challenge proctoring:** Opt-in screen and camera capture during timed employer assessments only, never always-on monitoring.
- **Real Rings IPC/API connector:** Replace `SimulatedRingsBackendAdapter` once Rings documentation and access are provided.
