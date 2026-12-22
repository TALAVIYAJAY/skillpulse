"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Database,
  Loader2,
  LogIn,
  Mic,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { ProfileMenu } from "@/components/ProfileMenu";
import type { AuthUser } from "@/lib/types";

const TOKEN_KEY = "skillpulse_auth_token_v1";

interface HealthResponse {
  status: string;
  problem_count?: number;
  env: {
    gemini_configured: boolean;
    database_configured: boolean;
  };
}

interface SessionSummary {
  id: string;
  candidate_label: string;
  problem_title: string;
  track: string;
  public_passed: number;
  public_total: number;
  hidden_passed: number;
  hidden_total: number;
  is_demo?: boolean;
  trust_card?: {
    total_score: number;
    level: string;
    level_code: string;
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
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-800/70 px-2.5 py-0.5 text-[11px] text-slate-300">
        <Loader2 className="h-3 w-3 animate-spin text-sky-400" />
        Checking
      </span>
    );
  }
  return ok ? (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
      <CheckCircle2 className="h-3 w-3" />
      {label}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
      <XCircle className="h-3 w-3" />
      Fallback
    </span>
  );
}

export default function HomePage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [attemptCount, setAttemptCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const savedToken =
      typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null;
    const authHeaders: HeadersInit = savedToken
      ? { Authorization: `Bearer ${savedToken}` }
      : {};

    Promise.all([
      fetch("/api/py/health", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/py/sessions?limit=6", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/py/auth/me", {
        cache: "no-store",
        credentials: "include",
        headers: authHeaders,
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(([h, s, me]) => {
      if (!active) return;
      if (h) setHealth(h as HealthResponse);
      if (s?.sessions) setSessions(s.sessions as SessionSummary[]);
      if (me?.user) {
        setUser(me.user as AuthUser);
        setAttemptCount(Number(me.history?.attempt_count || 0));
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSignOut = async () => {
    try {
      await fetch("/api/py/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // ignore
    }
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      // ignore
    }
    setUser(null);
    setAttemptCount(0);
  };

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_rgba(56,189,248,0.14),_transparent_55%)] px-6 py-8">
      <div className="mx-auto max-w-5xl">
        {/* Top Nav with persistent ProfileMenu */}
        <nav className="mb-10 flex items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-900/60 px-4 py-2.5 backdrop-blur">
          <Link href="/" className="text-sm font-bold text-white">
            Skill<span className="text-sky-400">Pulse</span>
          </Link>
          <div className="flex items-center gap-3">
            {user ? (
              <ProfileMenu
                user={user}
                attemptCount={attemptCount}
                onSignOut={handleSignOut}
              />
            ) : (
              <Link
                href="/assess"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                <LogIn className="h-3.5 w-3.5 text-sky-400" />
                Sign In
              </Link>
            )}
          </div>
        </nav>

        {/* Hero */}
        <header className="mb-12 text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-4 py-1.5 text-xs font-medium text-sky-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Zero-Storage Proof of Work · No Repo or NDA Required
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
            Skill<span className="text-sky-400">Pulse</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-slate-400 sm:text-lg">
            Passing hidden tests isn&apos;t enough. Verify real engineering
            ownership with randomized practical challenges, local client-side
            attention cues, code replay timelines, and a free voice AI concept
            defense.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/assess"
              className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-6 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400"
            >
              Start Live Assessment
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/report/demo-strong-ownership"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
            >
              View Sample Trust Card
            </Link>
          </div>
        </header>

        {/* Feature Cards */}
        <section className="mb-10 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <Code2 className="mb-3 h-5 w-5 text-sky-400" />
            <h2 className="text-sm font-semibold text-white">
              Two Sum · Locked Challenge
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              2-minute coding task in JavaScript, TypeScript &amp; Python 3 with
              randomized hidden tests and strict reference-solution grading.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <ShieldCheck className="mb-3 h-5 w-5 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">
              Zero-Biometric Privacy
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Optional MediaPipe face-mesh runs strictly in-browser. Zero video,
              images, or screen recordings are ever uploaded.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <Mic className="mb-3 h-5 w-5 text-violet-400" />
            <h2 className="text-sm font-semibold text-white">
              Rate-Limit-Proof Voice Defense
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Gemini Flash REST + TTS with automatic browser speech fallback
              highlights your exact code lines and verifies mastery.
            </p>
          </div>
        </section>

        {/* Seeded Demo Reports & Recent Sessions */}
        <section className="mb-10 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">
                Recruiter Trust Cards (1-Click Examples &amp; Recent Runs)
              </h2>
              <p className="text-xs text-slate-400">
                Neutral, evidence-first reports with interactive Code Replay
                timelines and ATS JSON export.
              </p>
            </div>
          </div>

          {sessions.length === 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Link
                href="/report/demo-strong-ownership"
                className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 transition hover:border-sky-500/40"
              >
                <div className="text-xs font-semibold text-emerald-300">
                  Strong Evidence · 95/100
                </div>
                <div className="mt-1 text-sm font-semibold text-white">
                  Demo Candidate A — Sliding-Window Rate Limiter
                </div>
              </Link>
              <Link
                href="/report/demo-followup-paste"
                className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 transition hover:border-amber-500/40"
              >
                <div className="text-xs font-semibold text-amber-300">
                  Follow-Up Recommended · 68/100
                </div>
                <div className="mt-1 text-sm font-semibold text-white">
                  Demo Candidate B — TTL Cache Operation Replay
                </div>
              </Link>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {sessions.map((s) => {
                const code = s.trust_card?.level_code || "followup";
                const cls =
                  code === "strong"
                    ? "text-emerald-300"
                    : code === "followup"
                    ? "text-amber-300"
                    : "text-rose-300";
                return (
                  <Link
                    key={s.id}
                    href={`/report/${s.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4 transition hover:border-sky-500/40"
                  >
                    <div>
                      <div className={`text-[11px] font-semibold ${cls}`}>
                        {s.trust_card?.level || "Reviewed"} ·{" "}
                        {s.trust_card?.total_score ?? 0}/100
                        {s.is_demo ? " · Seeded Example" : ""}
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-white">
                        {s.candidate_label}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-400">
                        {s.problem_title} · Hidden {s.hidden_passed}/
                        {s.hidden_total}
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-500" />
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* System Status Bar */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-900/50 px-4 py-3 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-sky-400" />
              API:
              <StatusPill
                loading={loading}
                ok={Boolean(health?.status === "ok")}
                label={`Online (${health?.problem_count ?? 8} tasks)`}
              />
            </span>
            <span className="inline-flex items-center gap-1.5">
              Gemini:
              <StatusPill
                loading={loading}
                ok={Boolean(health?.env.gemini_configured)}
                label="Configured"
              />
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-sky-400" />
              Neon DB:
              <StatusPill
                loading={loading}
                ok={Boolean(health?.env.database_configured)}
                label="Connected"
              />
            </span>
          </div>

          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-white">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-white">
              Terms
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
