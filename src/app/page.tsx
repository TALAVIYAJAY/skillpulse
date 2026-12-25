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

type HomeTab = "overview" | "rules" | "my-tests" | "templates";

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

/** Pure-SVG smooth line + gradient area chart (zero external dependencies). */
function ScoreLineChart({
  scores,
  color = "#38bdf8",
  gradId,
  passLine,
}: {
  scores: number[];
  color?: string;
  gradId: string;
  passLine?: number;
}) {
  const w = 360;
  const h = 110;
  const padX = 18;
  const padY = 14;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;

  const pts = scores.map((val, i) => {
    const x =
      scores.length === 1
        ? w / 2
        : padX + (i / (scores.length - 1)) * innerW;
    const clamped = Math.max(0, Math.min(100, val));
    const y = padY + (1 - clamped / 100) * innerH;
    return { x, y, val: clamped };
  });

  const linePath = pts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    pts.length > 1
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${h - padY} L ${pts[0].x.toFixed(1)} ${h - padY} Z`
      : "";

  const passY =
    passLine !== undefined ? padY + (1 - passLine / 100) * innerH : null;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-28 w-full overflow-visible">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Subtle horizontal grid */}
      {[0, 50, 100].map((v) => {
        const gy = padY + (1 - v / 100) * innerH;
        return (
          <line
            key={v}
            x1={padX}
            y1={gy}
            x2={w - padX}
            y2={gy}
            stroke="#1e293b"
            strokeWidth="1"
          />
        );
      })}

      {/* Optional dashed pass threshold line */}
      {passY !== null && (
        <>
          <line
            x1={padX}
            y1={passY}
            x2={w - padX}
            y2={passY}
            stroke="#34d399"
            strokeWidth="1"
            strokeDasharray="4 4"
            opacity="0.7"
          />
          <text
            x={w - padX}
            y={passY - 3}
            textAnchor="end"
            fill="#34d399"
            fontSize="8"
            opacity="0.85"
          >
            Pass {passLine}
          </text>
        </>
      )}

      {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
      {pts.length > 1 && (
        <path
          d={linePath}
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={p.x} cy={p.y} r="4.5" fill="#090d16" stroke={color} strokeWidth="2.2" />
          <text
            x={p.x}
            y={Math.max(9, p.y - 8)}
            textAnchor="middle"
            fill="#e2e8f0"
            fontSize="9"
            fontWeight="600"
          >
            {p.val}
          </text>
        </g>
      ))}
    </svg>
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
  const [activeTab, setActiveTab] = useState<HomeTab>("overview");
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
        const mine = await fetch("/api/py/my-sessions?limit=20", {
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

  const navTabs: Array<{ id: HomeTab; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "rules", label: "Rules & Criteria" },
    { id: "my-tests", label: "My Tests" },
    { id: "templates", label: "Report Templates" },
  ];

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_rgba(56,189,248,0.14),_transparent_55%)] px-6 py-8">
      <div className="mx-auto max-w-5xl">
        {/* Top Navigation with Section Tabs + ProfileMenu */}
        <nav className="mb-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-900/70 px-4 py-2.5 backdrop-blur">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className="text-sm font-bold text-white"
          >
            Skill<span className="text-sky-400">Pulse</span>
          </button>

          <div className="flex flex-wrap items-center gap-1">
            {navTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-sky-500/20 text-sky-300"
                      : "text-slate-400 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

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

        {/* TAB 1: Overview */}
        {activeTab === "overview" && (
          <div className="space-y-10">
            <header className="py-6 text-center">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-4 py-1.5 text-xs font-medium text-sky-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Zero-Storage Proof of Work · 2-Min Code + 2-Min Defense
              </div>
              <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
                Skill<span className="text-sky-400">Pulse</span>
              </h1>
              <p className="mx-auto mt-4 max-w-2xl text-base text-slate-400 sm:text-lg">
                Verify real engineering ownership with two unique Proof-of-Work
                flows: a proctored live coding exam and a camera-free PR / code
                ownership walkthrough.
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
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-5 py-3 text-sm font-medium text-emerald-200 transition hover:bg-emerald-500/20"
                >
                  Verify Your Own PR / Code
                </Link>
              </div>
            </header>

            <section className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                <Code2 className="mb-3 h-5 w-5 text-sky-400" />
                <h2 className="text-sm font-semibold text-white">
                  Two Sum · Locked Challenge
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  2-minute coding task in JavaScript, TypeScript &amp; Python 3
                  with randomized hidden tests and reference-solution grading.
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
                  PR &amp; Code Walkthrough
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  Camera-free, MCQ-free walkthrough for any public GitHub PR or
                  private snippet in any language.
                </p>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: Assessment Rules & Verdict Criteria */}
        {activeTab === "rules" && (
          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <div className="mb-5">
              <h2 className="text-xl font-bold text-white">
                Assessment Rules &amp; Verdict Criteria
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Clear rules evaluated before issuing a final{" "}
                <strong className="text-emerald-300">PASS</strong> or{" "}
                <strong className="text-rose-300">FAIL</strong> Trust Card.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5">
                <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  How to Pass (PASS)
                </div>
                <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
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

              <div className="rounded-xl border border-rose-500/35 bg-rose-500/5 p-5">
                <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-rose-300">
                  <XCircle className="h-4 w-4 shrink-0" />
                  Instant Disqualification (FAIL)
                </div>
                <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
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

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5">
                <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <Eye className="h-4 w-4 shrink-0" />
                  Context Only (Not Auto-Fail)
                </div>
                <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
                  <li>
                    • Head turns (<code className="text-amber-200">LEFT</code> /{" "}
                    <code className="text-amber-200">RIGHT</code> /{" "}
                    <code className="text-amber-200">UP</code> /{" "}
                    <code className="text-amber-200">DOWN</code> held &ge; 0.8s)
                  </li>
                  <li>• Normal typing glances, blinks &amp; camera shifts</li>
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
        )}

        {/* TAB 3: My Tests (Private History + Smooth SVG Line Charts) */}
        {activeTab === "my-tests" && (
          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <div className="mb-5">
              <h2 className="text-xl font-bold text-white">My Tests</h2>
              <p className="mt-1 text-xs text-slate-400">
                Private history &amp; progress trend charts linked only to your
                signed-in account.
              </p>
            </div>

            {!user ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-5">
                <div className="flex items-center gap-2.5 text-xs text-slate-300">
                  <Lock className="h-4 w-4 text-sky-400" />
                  Sign in to view your previous tests, walkthroughs, and score
                  trend charts.
                </div>
                <Link
                  href="/assess"
                  className="rounded-lg bg-sky-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                >
                  Sign In
                </Link>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Smooth SVG Line Charts */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">
                        Assessment Score Trend
                      </span>
                      <span className="font-mono text-sky-300">
                        {passRate}% pass rate · Unlimited
                      </span>
                    </div>
                    {liveAssessments.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-500">
                        Complete a Two Sum assessment to plot your trend line.
                      </p>
                    ) : (
                      <ScoreLineChart
                        scores={liveAssessments
                          .slice(0, 10)
                          .reverse()
                          .map((s) => s.trust_card?.total_score ?? 0)}
                        color="#38bdf8"
                        gradId="assessGrad"
                        passLine={70}
                      />
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">
                        PR Walkthrough Trend
                      </span>
                      <span className="font-mono text-emerald-300">
                        Avg {avgWalk}/100 · Unlimited
                      </span>
                    </div>
                    {walkthroughs.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-500">
                        Complete a PR/snippet walkthrough to plot your trend line.
                      </p>
                    ) : (
                      <ScoreLineChart
                        scores={walkthroughs
                          .slice(0, 10)
                          .reverse()
                          .map((s) => s.trust_card?.total_score ?? 0)}
                        color="#34d399"
                        gradId="walkGrad"
                      />
                    )}
                  </div>
                </div>

                {/* Live Assessments List */}
                <div>
                  <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                    My Live Assessments
                  </h3>
                  {liveAssessments.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No live coding exams yet.{" "}
                      <Link href="/assess" className="text-sky-400 hover:underline">
                        Start one →
                      </Link>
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

                {/* PR & Code Walkthroughs List */}
                <div>
                  <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                    My PR &amp; Code Walkthroughs
                  </h3>
                  {walkthroughs.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No PR or snippet walkthroughs yet.{" "}
                      <Link href="/verify" className="text-emerald-400 hover:underline">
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
            )}
          </section>
        )}

        {/* TAB 4: Read-Only Report Templates */}
        {activeTab === "templates" && (
          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <div className="mb-5 flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-sky-400" />
              <div>
                <h2 className="text-xl font-bold text-white">
                  How Reports Look (Read-Only Templates)
                </h2>
                <p className="text-xs text-slate-400">
                  Inspect sample Trust Cards for passing criteria, integrity
                  violations, and below-threshold failures.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              {REPORT_TEMPLATES.map((tpl) => (
                <Link
                  key={tpl.href}
                  href={tpl.href}
                  className={`flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-5 transition ${tpl.borderClass}`}
                >
                  <div>
                    <span
                      className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${tpl.badgeClass}`}
                    >
                      {tpl.badge}
                    </span>
                    <h3 className="mt-3 text-sm font-semibold text-white">
                      {tpl.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      {tpl.desc}
                    </p>
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1 text-[11px] font-medium text-sky-400">
                    Preview template <ArrowRight className="h-3 w-3" />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Footer System Status Bar */}
        <section className="mt-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-900/50 px-4 py-3 text-xs text-slate-400">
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
