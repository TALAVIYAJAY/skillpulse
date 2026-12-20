"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Code2,
  Database,
  Loader2,
  Mic,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";

interface HealthResponse {
  status: string;
  service: string;
  timestamp: string;
  env: {
    gemini_configured: boolean;
    database_configured: boolean;
  };
}

function StatusPill({
  ok,
  loading,
  label,
}: {
  ok: boolean;
  loading: boolean;
  label: string;
}) {
  if (loading) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/70 px-3 py-1 text-xs text-slate-300">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
        Checking...
      </span>
    );
  }
  return ok ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
      <CheckCircle2 className="h-3.5 w-3.5" />
      {label}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
      <XCircle className="h-3.5 w-3.5" />
      Not configured
    </span>
  );
}

export default function HomePage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    fetch("/api/py/health", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as HealthResponse;
      })
      .then((data) => {
        if (active) setHealth(data);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to reach API");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_rgba(56,189,248,0.12),_transparent_55%)] px-6 py-16">
      <div className="mx-auto max-w-4xl">
        <header className="mb-12 text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-4 py-1.5 text-xs font-medium tracking-wide text-sky-300">
            <Sparkles className="h-3.5 w-3.5" />
            Next.js + FastAPI Deployment Active
          </div>
          <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
            Skill<span className="text-sky-400">Pulse</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-slate-400 sm:text-lg">
            Passing hidden tests isn&apos;t enough. Verify real engineering
            ownership with randomized practical challenges, zero-storage local
            attention cues, code replay timelines, and voice AI concept defense.
          </p>
        </header>

        <section className="mb-10 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-2xl backdrop-blur">
          <div className="mb-4 flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                System Health Check
              </h2>
              <p className="text-xs text-slate-400">
                Live verification of frontend → FastAPI (<code>/api/py/health</code>)
              </p>
            </div>
            <StatusPill
              loading={loading}
              ok={Boolean(health && health.status === "ok")}
              label="FastAPI Online"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-950/60 px-4 py-3">
              <div className="flex items-center gap-2.5 text-sm text-slate-200">
                <Sparkles className="h-4 w-4 text-sky-400" />
                Gemini API Key
              </div>
              <StatusPill
                loading={loading}
                ok={Boolean(health?.env.gemini_configured)}
                label="Configured"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-950/60 px-4 py-3">
              <div className="flex items-center gap-2.5 text-sm text-slate-200">
                <Database className="h-4 w-4 text-sky-400" />
                Neon Postgres (DATABASE_URL)
              </div>
              <StatusPill
                loading={loading}
                ok={Boolean(health?.env.database_configured)}
                label="Connected"
              />
            </div>
          </div>

          {error && (
            <p className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              API check warning: {error}
            </p>
          )}
        </section>

        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
            <Code2 className="mb-3 h-5 w-5 text-sky-400" />
            <h3 className="text-sm font-semibold text-white">
              Practical Challenges
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Randomized real-world coding tasks with sandboxed browser hidden
              tests — no repo access or NDAs required.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
            <ShieldCheck className="mb-3 h-5 w-5 text-emerald-400" />
            <h3 className="text-sm font-semibold text-white">
              Zero-Storage Privacy
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Client-side face-mesh cues and a lightweight code replay timeline.
              No raw video or biometrics ever leave the browser.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
            <Mic className="mb-3 h-5 w-5 text-violet-400" />
            <h3 className="text-sm font-semibold text-white">
              Voice Concept Defense
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Targeted follow-up questions tied to the candidate&apos;s exact
              code lines to verify real understanding.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
