"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Database,
  Eye,
  FileCheck2,
  Loader2,
  Lock,
  LogIn,
  ShieldAlert,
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
  problem_id?: string;
  candidate_label: string;
  problem_title: string;
  track: string;
  language?: string;
  public_passed: number;
  public_total: number;
  hidden_passed: number;
  hidden_total: number;
  trust_card?: {
    verdict?: string;
    total_score: number;
    level: string;
    level_code: string;
    cheating_flagged?: boolean;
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

const REPORT_TEMPLATES = [
  {
    href: "/report/demo-strong-ownership",
    badge: "PASS · Meets Score + Integrity",
    badgeClass: "text-emerald-300 border-emerald-500/30 bg-emerald-500/10",
    borderClass: "hover:border-emerald-500/40",
    title: "Strong Evidence (95/100)",
    desc: "All hidden tests passed, concept defense verified, zero cheating flags.",
  },
  {
    href: "/report/demo-fail-integrity",
    badge: "FAIL · Integrity Violation",
    badgeClass: "text-rose-300 border-rose-500/30 bg-rose-500/10",
    borderClass: "hover:border-rose-500/40",
    title: "Auto-FAIL Despite High Score (88/100)",
    desc: "Second face, tab switch, or large paste overrides a high coding score.",
  },
  {
    href: "/report/demo-followup-paste",
    badge: "FAIL · Below Pass Threshold",
    badgeClass: "text-amber-300 border-amber-500/30 bg-amber-500/10",
    borderClass: "hover:border-amber-500/40",
    title: "Weak Concept Defense (68/100)",
    desc: "Code passed tests, but defense score fell below the 70/100 passing bar.",
  },
];

export default function HomePage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [mySessions, setMySessions] = useState<SessionSummary[]>([]);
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
      fetch("/api/py/auth/me", {
        cache: "no-store",
        credentials: "include",
        headers: authHeaders,
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(async ([h, me]) => {
      if (!active) return;
      if (h) setHealth(h as HealthResponse);
      if (me?.user) {
        setUser(me.user as AuthUser);
        setAttemptCount(Number(me.history?.attempt_count || 0));
        const mine = await fetch("/api/py/my-sessions?limit=10", {
          cache: "no-store",
          credentials: "include",
          headers: authHeaders,
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        if (active && mine?.sessions) {
          setMySessions(mine.sessions as SessionSummary[]);
        }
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
    setMySessions([]);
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
            Zero-Storage Proof of Work · 2-Min Code + 2-Min Defense
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
            Skill<span className="text-sky-400">Pulse</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-slate-400 sm:text-lg">
            Verify real engineering ownership with a timed Two Sum challenge,
            local 478-point face-mesh cues, lightweight code replay, and a
            deterministic PASS / FAIL integrity gate.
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
              href="/verify"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 text-sm font-medium text-slate-200 transition hover:border-sky-500/50 hover:bg-slate-800"
            >
              Verify Your Own PR / Code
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
              478-Pt Local Face Mesh
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Auto-calibrated gaze &amp; head-pose tracking runs strictly
              in-browser. Zero video frames ever leave your device.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <ShieldAlert className="mb-3 h-5 w-5 text-violet-400" />
            <h2 className="text-sm font-semibold text-white">
              Hard PASS / FAIL Gate
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Passing requires both score &ge; 70/100 and a clean integrity
              check — any tab switch, large paste, or second face fails.
            </p>
          </div>
        </section>

        {/* Section: Assessment Rules & Verdict Criteria */}
        <section className="mb-8 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-white">
              Assessment Rules &amp; Verdict Criteria
            </h2>
            <p className="text-xs text-slate-400">
              Clear rules evaluated before issuing a final{" "}
              <strong className="text-emerald-300">PASS</strong> or{" "}
              <strong className="text-rose-300">FAIL</strong> Trust Card.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {/* Pass Criteria */}
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
              <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                How to Pass (PASS)
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                <li>
                  • Score <strong className="text-white">&ge; 70 / 100</strong>{" "}
                  (Code 35 · Defense 45 · Signals 20)
                </li>
                <li>
                  • Pass at least <strong className="text-white">1 hidden test</strong>{" "}
                  with real logic (empty/<code>{"{}"}</code> scores 0)
                </li>
                <li>
                  • Complete the <strong className="text-white">2-min defense</strong>{" "}
                  (30s single MCQ · 30s multi-select · 60s text)
                </li>
                <li>• Zero integrity violations during Stage 1</li>
              </ul>
            </div>

            {/* Disqualification Rules */}
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/5 p-4">
              <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-rose-300">
                <XCircle className="h-4 w-4 shrink-0" />
                Instant Disqualification (FAIL)
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                <li>
                  • <strong className="text-white">Tab switch</strong> during
                  coding (&ge; 1&times;)
                </li>
                <li>
                  • <strong className="text-white">Large paste</strong>{" "}
                  (&ge; 80 chars, &ge; 1&times;)
                </li>
                <li>
                  • <strong className="text-white">2+ faces</strong> detected in
                  camera frame (&ge; 1&times;)
                </li>
                <li>
                  • <strong className="text-white">Off-screen gaze</strong>{" "}
                  &ge; 20.0s total or high AI cheating risk{" "}
                  <span className="text-rose-300">(overrides high score)</span>
                </li>
              </ul>
            </div>

            {/* Supporting Context */}
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
              <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-amber-300">
                <Eye className="h-4 w-4 shrink-0" />
                Context Only (Not Auto-Fail)
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                <li>
                  • Head turns (<code className="text-amber-200">LEFT</code> /{" "}
                  <code className="text-amber-200">RIGHT</code> /{" "}
                  <code className="text-amber-200">UP</code> /{" "}
                  <code className="text-amber-200">DOWN</code> held &ge; 0.8s)
                </li>
                <li>• Normal typing glances, blinks &amp; camera angle shifts</li>
                <li>
                  • Reviewed as <strong className="text-white">supporting context</strong>{" "}
                  by Gemini AI at submission
                </li>
                <li>
                  • <strong className="text-emerald-300">Zero video</strong>,
                  audio, or screen recording ever stored
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Section 1: My Tests (Strictly Private to Signed-In User) */}
        <section className="mb-8 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">My Tests</h2>
              <p className="text-xs text-slate-400">
                Private assessment history linked only to your signed-in account.
              </p>
            </div>
          </div>

          {!user ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex items-center gap-2.5 text-xs text-slate-300">
                <Lock className="h-4 w-4 text-sky-400" />
                Sign in to view your previous tests and Trust Card reports.
              </div>
              <Link
                href="/assess"
                className="rounded-lg bg-slate-800 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
              >
                Sign In
              </Link>
            </div>
          ) : mySessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/40 p-5 text-center text-xs text-slate-400">
              No completed tests for <span className="text-slate-200">{user.email}</span> yet.{" "}
              <Link href="/assess" className="font-medium text-sky-400 hover:underline">
                Start your first Two Sum assessment →
              </Link>
            </div>
          ) : (
            (() => {
              const liveAssessments = mySessions.filter(
                (s) => !s.problem_id?.startsWith("custom-")
              );
              const walkthroughs = mySessions.filter((s) =>
                s.problem_id?.startsWith("custom-")
              );
              const passCount = liveAssessments.filter(
                (s) => s.trust_card?.verdict === "PASS"
              ).length;
              const passRate = liveAssessments.length
                ? Math.round((passCount / liveAssessments.length) * 100)
                : 0;
              const avgWalk = walkthroughs.length
                ? Math.round(
                    walkthroughs.reduce(
                      (sum, s) => sum + (s.trust_card?.total_score ?? 0),
                      0
                    ) / walkthroughs.length
                  )
                : 0;
              return (
                <div className="space-y-5">
                  {/* Compact Pure-SVG Progress Overview Charts */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-white">
                          Assessment Progress
                        </span>
                        <span className="font-mono text-sky-300">
                          {passCount} passed of {liveAssessments.length}{" "}
                          {liveAssessments.length === 1 ? "attempt" : "attempts"} ({passRate}%)
                        </span>
                      </div>
                      {liveAssessments.length === 0 ? (
                        <p className="text-[11px] text-slate-500">
                          Complete a Two Sum run to plot score trends.
                        </p>
                      ) : (
                        <div className="flex h-16 items-end gap-2 pt-2">
                          {liveAssessments
                            .slice(0, 8)
                            .reverse()
                            .map((s) => {
                              const sc = s.trust_card?.total_score ?? 0;
                              const isP = s.trust_card?.verdict === "PASS";
                              return (
                                <div
                                  key={s.id}
                                  className="flex flex-1 flex-col items-center gap-1"
                                  title={`${s.problem_title}: ${sc}/100 (${isP ? "PASS" : "FAIL"})`}
                                >
                                  <div
                                    className={`w-full rounded-t ${
                                      isP ? "bg-emerald-400" : "bg-rose-400/80"
                                    }`}
                                    style={{ height: `${Math.max(8, Math.round(sc * 0.48))}px` }}
                                  />
                                  <span className="text-[9px] text-slate-500">{sc}</span>
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-white">
                          PR Walkthrough Progress
                        </span>
                        <span className="font-mono text-emerald-300">
                          Avg {avgWalk}/100 · {walkthroughs.length}{" "}
                          {walkthroughs.length === 1 ? "walkthrough" : "walkthroughs"}
                        </span>
                      </div>
                      {walkthroughs.length === 0 ? (
                        <p className="text-[11px] text-slate-500">
                          Complete a PR/snippet walkthrough to track understanding.
                        </p>
                      ) : (
                        <div className="flex h-16 items-end gap-2 pt-2">
                          {walkthroughs
                            .slice(0, 8)
                            .reverse()
                            .map((s) => {
                              const sc = s.trust_card?.total_score ?? 0;
                              return (
                                <div
                                  key={s.id}
                                  className="flex flex-1 flex-col items-center gap-1"
                                  title={`${s.problem_title}: ${sc}/100`}
                                >
                                  <div
                                    className="w-full rounded-t bg-gradient-to-t from-sky-500 to-emerald-400"
                                    style={{ height: `${Math.max(8, Math.round(sc * 0.48))}px` }}
                                  />
                                  <span className="text-[9px] text-slate-500">{sc}</span>
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                      My Live Assessments ({liveAssessments.length})
                    </h3>
                    {liveAssessments.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No live coding exams yet.
                      </p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {liveAssessments.map((s) => {
                          const isPass = s.trust_card?.verdict === "PASS";
                          return (
                            <Link
                              key={s.id}
                              href={`/report/${s.id}`}
                              className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4 transition hover:border-sky-500/40"
                            >
                              <div>
                                <div
                                  className={`text-[11px] font-semibold ${
                                    isPass ? "text-emerald-300" : "text-rose-300"
                                  }`}
                                >
                                  {s.trust_card?.verdict || (isPass ? "PASS" : "FAIL")} ·{" "}
                                  {s.trust_card?.total_score ?? 0}/100
                                  {s.trust_card?.cheating_flagged
                                    ? " · Integrity Flag"
                                    : ""}
                                </div>
                                <div className="mt-0.5 text-sm font-semibold text-white">
                                  {s.problem_title}{" "}
                                  <span className="text-xs font-normal text-slate-400">
                                    ({s.language || "js"})
                                  </span>
                                </div>
                                <div className="mt-0.5 text-xs text-slate-400">
                                  Public {s.public_passed}/{s.public_total} · Hidden{" "}
                                  {s.hidden_passed}/{s.hidden_total}
                                </div>
                              </div>
                              <ArrowRight className="h-4 w-4 shrink-0 text-slate-500" />
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                      My PR &amp; Code Walkthroughs ({walkthroughs.length})
                    </h3>
                    {walkthroughs.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No PR or snippet walkthroughs yet.{" "}
                        <Link
                          href="/verify"
                          className="text-emerald-400 hover:underline"
                        >
                          Try one →
                        </Link>
                      </p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {walkthroughs.map((s) => (
                          <Link
                            key={s.id}
                            href={`/report/${s.id}`}
                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4 transition hover:border-emerald-500/40"
                          >
                            <div>
                              <div className="text-[11px] font-semibold text-emerald-300">
                                {s.problem_id === "custom-pr"
                                  ? "Public PR"
                                  : "Private Snippet"}{" "}
                                · Score {s.trust_card?.total_score ?? 0}/100
                              </div>
                              <div className="mt-0.5 text-sm font-semibold text-white">
                                {s.problem_title}
                              </div>
                              <div className="mt-0.5 text-xs text-slate-400">
                                Language: {s.language || "code"} · Camera-free walkthrough
                              </div>
                            </div>
                            <ArrowRight className="h-4 w-4 shrink-0 text-slate-500" />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()
          )}
        </section>

        {/* Section 2: Read-Only Report Templates (Criteria Guide) */}
        <section className="mb-10 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <div className="mb-4 flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-sky-400" />
            <div>
              <h2 className="text-base font-semibold text-white">
                How Reports Look (Read-Only Templates)
              </h2>
              <p className="text-xs text-slate-400">
                Inspect sample Trust Cards for passing criteria, integrity
                violations, and below-threshold failures.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {REPORT_TEMPLATES.map((tpl) => (
              <Link
                key={tpl.href}
                href={tpl.href}
                className={`flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-4 transition ${tpl.borderClass}`}
              >
                <div>
                  <span
                    className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${tpl.badgeClass}`}
                  >
                    {tpl.badge}
                  </span>
                  <h3 className="mt-2.5 text-sm font-semibold text-white">
                    {tpl.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    {tpl.desc}
                  </p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-sky-400">
                  Preview template <ArrowRight className="h-3 w-3" />
                </span>
              </Link>
            ))}
          </div>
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
                label="Online"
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
