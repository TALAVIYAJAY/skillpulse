import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function TermsPage() {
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

        <h1 className="text-3xl font-bold text-white">Terms of Service</h1>

        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-sm leading-relaxed">
          <h2 className="font-semibold text-white">1. Decision Support Only</h2>
          <p>
            SkillPulse provides structured proof-of-work signals and concept-defense
            summaries to assist human reviewers. Scores and cues are informational
            evidence and should never be the sole automated basis for a hiring
            decision.
          </p>

          <h2 className="pt-2 font-semibold text-white">2. Safe Sandboxed Execution</h2>
          <p>
            All candidate code runs inside an isolated client-side browser Web
            Worker with a strict timeout. Submitted snippets should not include
            credentials, private keys, or proprietary employer code.
          </p>

          <h2 className="pt-2 font-semibold text-white">3. Service Availability</h2>
          <p>
            Voice synthesis and AI evaluation use graceful fallback mechanisms when
            third-party API quotas are reached so assessments remain usable.
          </p>
        </section>
      </div>
    </main>
  );
}
