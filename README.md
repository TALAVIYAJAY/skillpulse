# SkillPulse

*Passing hidden tests isn't enough. SkillPulse verifies a candidate actually understands the code they wrote using randomized practical challenges, zero-storage local attention cues, a lightweight code replay timeline, and a voice AI concept defense.*

## Architecture
- **Frontend:** Next.js (App Router) + TypeScript + Tailwind CSS + CodeMirror 6
- **Hidden Tests:** Sandboxed browser Web Worker (zero backend `exec()`)
- **Privacy-First Signals:** Client-side MediaPipe `FaceLandmarker` (WASM) + activity/code replay timeline (zero video/biometrics stored)
- **Voice AI Defense:** Gemini Flash REST (multi-model fallback) + Gemini TTS REST with automatic browser Web Speech API fallback
- **Backend & DB:** FastAPI (`/api/py/*`) + Neon Serverless Postgres on a single Vercel deployment

## Status
Initial repository scaffolded. Application code coming next.
