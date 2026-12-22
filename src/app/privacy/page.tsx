import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#090d16] px-6 py-14 text-slate-300">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to SkillPulse
        </Link>

        <div className="flex items-center gap-2 text-emerald-400">
          <ShieldCheck className="h-5 w-5" />
          <span className="text-xs font-semibold uppercase tracking-wider">
            Zero-Biometric Design
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white">Privacy Policy</h1>

        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-sm leading-relaxed">
          <h2 className="font-semibold text-white">1. No Video or Biometrics Stored</h2>
          <p>
            When you optionally enable the camera during a SkillPulse assessment,
            MediaPipe Face Landmarker runs 100% locally inside your browser using
            WebAssembly. Raw webcam frames, audio recordings, facial images, and
            landmark coordinates never leave your device and are discarded when the
            session ends.
          </p>

          <h2 className="pt-2 font-semibold text-white">2. No Screen Recording</h2>
          <p>
            SkillPulse never captures or uploads your screen. Instead, it stores a
            lightweight JSON Code Replay timeline (~5–15 KB) containing periodic
            code snapshots and numeric session cues (paste bursts, tab switches,
            off-screen gaze duration, and second-face counts).
          </p>

          <h2 className="pt-2 font-semibold text-white">3. Neutral Evidence &amp; Transparency</h2>
          <p>
            SkillPulse never labels a person as &ldquo;fake&rdquo; or a
            &ldquo;cheater.&rdquo; Every candidate can view the exact same shareable
            Recruiter Trust Card link as the hiring team so they can explain any
            flagged context before a decision is made.
          </p>
        </section>
      </div>
    </main>
  );
}
