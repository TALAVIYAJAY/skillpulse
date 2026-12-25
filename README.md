# SkillPulse

*Passing hidden tests isn't enough. **SkillPulse** verifies a candidate actually understands the code they wrote using randomized practical challenges, zero-storage local attention cues, a lightweight code replay timeline, and a free, rate-limit-proof voice AI concept defense.*

## Core Features
- **Verify Any Public PR or Private Code Snippet (`/verify`):** Fetch any **public GitHub PR diff** (zero OAuth, capped at 200 lines — tested live against `toss/es-toolkit#2248`) **or** paste a private/sanitized snippet in **any language** (`Python`, `JS`, `TS`, `Go`, `Java`, `C++`, `Rust`) to generate a custom `30s + 30s + 60s` ownership defense without executing untrusted repo code.
- **Assessment Rules & Verdict Criteria (on `/`):** Clear 3-column guide showing `PASS` criteria, instant `FAIL` disqualifications, and context-only cues before starting.
- **Random Unseen Picker + Randomized Hidden Tests:** Every session picks an unseen problem and generates fresh randomized hidden edge-case inputs executed safely inside an isolated browser **Web Worker** (never `exec()` on the server).
- **Compulsory Candidate Accounts (No Password Reset Overhead):** Salted PBKDF2 Email + Password auth (`sp_users` in Neon Postgres) with HMAC-signed session tokens so repeat attempts automatically serve **unseen challenges** and show `Attempt #N` on Trust Cards.
- **Multi-Language Sandbox (`JavaScript`, `TypeScript`, `Python 3`):** Instant isolated browser **Web Worker** for JS/TS and real **Pyodide (WASM)** for Python 3 — zero backend `exec()` risk. *(C/C++/Java are cleanly planned behind a future self-hosted Judge0/Piston adapter.)*
- **Compulsory 478-Dot Local Face Mesh:** Client-side **MediaPipe `FaceLandmarker` (WASM)** renders the full 478-point connected wireframe, eye/iris rings, lips, and live `Yaw° / Pitch° / Blinks / Faces` HUD. Zero video frames ever leave the browser.
- **Lightweight Code Replay Timeline:** Captures ~5–15 KB JSON edit snapshots and timestamped events (`paste_burst`, `tab_switch`, `test_failed`, `test_passed`) instead of invasive screen recording.
- **2-Minute Timed Concept Defense (Zero Voice Flakiness):**
  - **Q1 (`00:30`):** Single-choice MCQ (core logic / complexity — deterministic grading).
  - **Q2 (`00:30`):** Multi-select MCQ (edge cases — deterministic grading).
  - **Q3 (`01:00`):** Short written explanation linked to exact code lines and camera/paste irregularities (Gemini Flash + reference-solution grading with fallback).
- **Hard `PASS` / `FAIL` Verdict Gate:** Requires **BOTH** minimum score (`>= 70/100` + hidden tests passed) **AND** non-cheating integrity review (hard camera/paste triggers + Gemini AI log review). Even `100/100` code produces `FAIL` if cheating is flagged.
- **Neutral Recruiter Trust Card (`/report/[id]`):** Persisted in **Neon Serverless Postgres** with transparent 0–100 component scores, plain-English evidence statements (never calling anyone a "cheater" or "fake"), interactive Code Replay scrubber, shareable link, and ATS JSON export (`GET /api/py/sessions/{id}/export`).
- **Privacy & Terms:** Live `/privacy` and `/terms` routes documenting zero-biometric storage.

## Stack
- **Frontend:** Next.js 14 (App Router) + TypeScript + Tailwind CSS + MediaPipe Tasks Vision (WASM)
- **Backend:** FastAPI (`/api/py/*`) + `google-genai` REST + `psycopg2-binary`
- **Database:** Neon Serverless Postgres (auto-migrating + 2 seeded example reports)
- **Deployment:** Single unified Vercel project (`vercel.json`)

## API Endpoints
| Method | Route | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/py/health` | Health check + env readiness |
| `GET` | `/api/py/problems` | List curated challenge bank |
| `POST` | `/api/py/problems/random` | Pick unseen random challenge + fresh hidden tests |
| `POST` | `/api/py/sessions/submit` | Save attempt & generate line-linked defense plan |
| `POST` | `/api/py/sessions/{id}/answer` | Evaluate defense answer & update Trust Card |
| `POST` | `/api/py/sessions/{id}/finalize` | Finalize and persist Trust Card score |
| `POST` | `/api/py/tts` | Optional Gemini TTS audio with browser fallback |
| `GET` | `/api/py/sessions` | List seeded demo & recent sessions |
| `GET` | `/api/py/sessions/{id}` | Full Recruiter Trust Card + Code Replay data |
| `GET` | `/api/py/sessions/{id}/export` | Clean ATS / DevSpot JSON export |

## Verification & Measured Benchmark
```powershell
# Automated unit/eval suite
python evals/run_evals.py

# 60-session labeled Verdict & Integrity Gate benchmark
python evals/benchmark.py
```

Latest automated eval result: **`21 passed, 0 failed`**.

### 60-Session Verdict Gate Benchmark (`evals/benchmark.py`)
| Scenario Archetype | Expected | Matched |
| :--- | :--- | ---: |
| Honest passing sessions | `PASS` | `20 / 20` |
| Empty / stub `{}` submissions | `FAIL` | `10 / 10` |
| High code score + weak defense | `FAIL` | `10 / 10` |
| Perfect code + tab switch / large paste | `FAIL` | `10 / 10` |
| Perfect code + 2nd face / ≥ 20s off-screen | `FAIL` | `10 / 10` |
| **Total Accuracy / Precision / Recall / FPR** | — | **`100.0% / 100.0% / 100.0% / 0.0%`** |

*(Measured on deterministic synthetic archetypes to verify rule correctness and zero false positives — not real applicant error rates.)*

## Environment Variables
- `GEMINI_API_KEY` — Google AI Studio free-tier key (server-side only)
- `DATABASE_URL` — Neon Serverless Postgres URL (auto-injected by Vercel Storage)
