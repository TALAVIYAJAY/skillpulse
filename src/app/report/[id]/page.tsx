"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Loader2, ShieldCheck, XCircle } from "lucide-react";
import { CodeReplay } from "@/components/CodeReplay";
import type { SessionRecord } from "@/lib/types";

export default function ReportPage() {
  const params = useParams<{ id: string }>();
  const sessionId = params?.id || "";
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    fetch(`/api/py/sessions/${sessionId}`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Report not found (HTTP ${res.status})`);
        return (await res.json()) as SessionRecord;
      })
      .then((data) => {
        if (active) setSession(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Load error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId]);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#090d16] text-sm text-slate-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-sky-400" />
        Loading Trust Card...
      </main>
    );
  }

  if (error || !session) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#090d16] px-6 text-center">
        <p className="text-sm text-rose-300">{error || "Report not found"}</p>
        <Link
          href="/"
          className="mt-4 rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-200 hover:bg-slate-800"
        >
          Back to Home
        </Link>
      </main>
    );
  }

  const tc = session.trust_card;
  const isWalkthrough = Boolean(session.problem_id?.startsWith("custom-"));

  if (isWalkthrough) {
    const qa = session.qa_transcript || [];
    const avgScore = qa.length
      ? Math.round(qa.reduce((sum, item) => sum + (item.score || 0), 0) / qa.length)
      : tc.total_score || 0;
    const radius = 42;
    const circ = 2 * Math.PI * radius;
    const dashOffset = circ - (Math.max(0, Math.min(100, avgScore)) / 100) * circ;

    return (
      <main className="min-h-screen bg-[#090d16] px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-5xl space-y-6">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Home
              </Link>
              <span className="text-slate-700">|</span>
              <span className="text-xs text-slate-400">
                Code Ownership Report · <code className="text-slate-300">{session.id}</code>
              </span>
            </div>
            <Link
              href="/verify"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Walk Through Another PR
            </Link>
          </header>

          {/* Hero with SVG Radial Understanding Gauge */}
          <section className="rounded-2xl border border-emerald-500/30 bg-slate-900/75 p-6">
            <div className="flex flex-wrap items-center justify-between gap-6">
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {session.problem_id === "custom-pr" ? "Public PR Walkthrough" : "Private Snippet Walkthrough"}
                  </span>
                  <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300">
                    {session.language}
                  </span>
                </div>
                <h1 className="text-2xl font-bold text-white">
                  {session.problem_title}
                </h1>
                <p className="mt-1 text-xs text-slate-400">
                  Author: <span className="text-slate-200">{session.candidate_label}</span> · Camera-free · No cheating labels applied
                </p>
              </div>

              <div className="relative flex h-28 w-28 items-center justify-center rounded-2xl border border-slate-800 bg-slate-950">
                <svg className="h-24 w-24 -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r={radius} fill="none" stroke="#1e293b" strokeWidth="8" />
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke={avgScore >= 70 ? "#34d399" : avgScore >= 40 ? "#38bdf8" : "#f59e0b"}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={dashOffset}
                  />
                </svg>
                <div className="absolute text-center">
                  <div className="text-2xl font-extrabold text-white">{avgScore}</div>
                  <div className="text-[9px] uppercase tracking-wider text-slate-500">
                    / 100
                  </div>
                </div>
              </div>
            </div>

            {/* 3-Prompt Understanding Bar Chart */}
            {qa.length > 0 && (
              <div className="mt-6 space-y-3 rounded-xl border border-slate-800/80 bg-slate-950/60 p-4">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Prompt-by-Prompt Understanding Breakdown
                </h2>
                {qa.map((item, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200">{item.concept}</span>
                      <span className="font-mono text-emerald-300">{item.score}/100</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400"
                        style={{ width: `${Math.max(2, Math.min(100, item.score))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Code / Diff Snapshot */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <h2 className="mb-3 text-sm font-semibold text-white">
              Reviewed Code / Diff
            </h2>
            <pre className="max-h-80 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-200">
              {session.code}
            </pre>
          </section>

          {/* Walkthrough Responses */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <h2 className="mb-4 text-sm font-semibold text-white">
              Walkthrough Feedback
            </h2>
            {qa.length === 0 ? (
              <p className="text-xs text-slate-400">No walkthrough responses recorded.</p>
            ) : (
              <div className="space-y-3">
                {qa.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-emerald-300">{item.concept}</span>
                      <span className="font-semibold text-white">{item.score}/100</span>
                    </div>
                    <p className="mt-1.5 font-medium text-white">Q: {item.question}</p>
                    <p className="mt-1 text-slate-300">A: {item.answer}</p>
                    <p className="mt-1.5 text-slate-400">Review: {item.feedback}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    );
  }

  const verdict = tc.verdict || (tc.total_score >= 70 && !tc.cheating_flagged ? "PASS" : "FAIL");
  const isPass = verdict === "PASS";
  const badgeStyle = isPass
    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
    : "border-rose-500/40 bg-rose-500/15 text-rose-300";

  const criteria = tc.criteria || [
    {
      name: `Minimum Score (>= ${tc.min_pass_score ?? 70}/100 & hidden tests)`,
      passed: tc.total_score >= (tc.min_pass_score ?? 70) && session.hidden_passed > 0,
      detail: `Score ${tc.total_score}/100 · Hidden ${session.hidden_passed}/${session.hidden_total}`,
    },
    {
      name: "Integrity & Non-Cheating Check",
      passed: !tc.cheating_flagged && (session.cues?.second_face_events ?? 0) === 0,
      detail:
        tc.integrity_review?.summary ||
        (tc.cheating_flagged
          ? "Integrity violation detected in camera/behavior logs."
          : "No severe integrity violations detected."),
    },
  ];

  const irregularityLog = session.cues?.irregularity_log || [];

  return (
    <main className="min-h-screen bg-[#090d16] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Home
            </Link>
            <span className="text-slate-700">|</span>
            <span className="text-xs text-slate-400">
              Trust Card · <code className="text-slate-300">{session.id}</code>
            </span>
            {session.is_demo && (
              <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-300">
                Seeded Example
              </span>
            )}
          </div>

          <Link
            href="/assess"
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
          >
            Start New Assessment
          </Link>
        </header>

        {/* Hero Summary */}
        <section
          className={`rounded-2xl border p-6 ${
            isPass
              ? "border-emerald-500/30 bg-slate-900/70"
              : "border-rose-500/40 bg-slate-900/80"
          }`}
        >
          {/* Prominent PASS / FAIL Verdict Banner */}
          <div
            className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
              isPass
                ? "border-emerald-500/40 bg-emerald-500/10"
                : "border-rose-500/40 bg-rose-500/10"
            }`}
          >
            <div className="flex items-center gap-3">
              {isPass ? (
                <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-400" />
              ) : (
                <XCircle className="h-6 w-6 shrink-0 text-rose-400" />
              )}
              <div>
                <div
                  className={`text-sm font-extrabold tracking-wide ${
                    isPass ? "text-emerald-300" : "text-rose-300"
                  }`}
                >
                  FINAL VERDICT: {verdict}
                  {tc.cheating_flagged ? " · INTEGRITY VIOLATION" : ""}
                </div>
                <p className="text-xs text-slate-300">
                  {tc.verdict_reason ||
                    (isPass
                      ? "Passed both minimum score and non-cheating integrity criteria."
                      : "Failed minimum score or integrity criteria.")}
                </p>
              </div>
            </div>
            <span
              className={`rounded-full border px-3 py-1 text-xs font-bold ${badgeStyle}`}
            >
              {verdict}
            </span>
          </div>

          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${badgeStyle}`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {tc.level}
                </span>
                <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300">
                  {session.track} · {session.language}
                </span>
              </div>
              <h1 className="text-2xl font-bold text-white">
                {session.candidate_label}
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Challenge:{" "}
                <span className="text-slate-200">{session.problem_title}</span> ·
                Public {session.public_passed}/{session.public_total} · Hidden{" "}
                {session.hidden_passed}/{session.hidden_total}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950 px-6 py-4 text-center">
              <div className="text-[11px] uppercase tracking-wider text-slate-500">
                Evidence Score
              </div>
              <div className="mt-1 text-4xl font-extrabold text-white">
                {tc.total_score}
                <span className="text-lg font-medium text-slate-500">/100</span>
              </div>
            </div>
          </div>

          {/* Component Score Bars */}
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[
              {
                label: "Code Correctness",
                val: tc.breakdown.correctness,
                max: tc.breakdown.correctness_max,
                color: "bg-sky-400",
              },
              {
                label: "Concept Defense",
                val: tc.breakdown.defense_mastery,
                max: tc.breakdown.defense_max,
                color: "bg-emerald-400",
              },
              {
                label: "Session Signals",
                val: tc.breakdown.session_signals,
                max: tc.breakdown.signals_max,
                color: "bg-violet-400",
              },
            ].map((bar) => (
              <div
                key={bar.label}
                className="rounded-xl border border-slate-800/80 bg-slate-950/70 p-3"
              >
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-slate-400">{bar.label}</span>
                  <span className="font-semibold text-white">
                    {bar.val}/{bar.max}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full ${bar.color}`}
                    style={{
                      width: `${bar.max > 0 ? Math.round((bar.val / bar.max) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Pass / Fail Criteria Checklist */}
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {criteria.map((c) => (
              <div
                key={c.name}
                className={`rounded-xl border p-3.5 ${
                  c.passed
                    ? "border-emerald-500/30 bg-emerald-500/5"
                    : "border-rose-500/35 bg-rose-500/10"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">{c.name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      c.passed
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-rose-500/20 text-rose-300"
                    }`}
                  >
                    {c.passed ? "PASS" : "FAIL"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-300">{c.detail}</p>
              </div>
            ))}
          </div>

          {/* Neutral Plain-English Reasons */}
          <div className="mt-6 rounded-xl border border-slate-800/80 bg-slate-950/50 p-4">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Evidence &amp; Context
            </h2>
            <ul className="space-y-1.5 text-sm text-slate-200">
              {tc.reasons.map((r, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Numeric Signals (Zero Biometrics) */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: "Large Pastes", val: session.cues.large_paste_count ?? 0 },
            { label: "Tab Switches", val: session.cues.tab_switches ?? 0 },
            {
              label: "Off-Screen Gaze",
              val: `${Number(session.cues.offscreen_gaze_sec ?? 0).toFixed(1)}s`,
            },
            { label: "2+ Face Events", val: session.cues.second_face_events ?? 0 },
            { label: "Duration", val: `${session.cues.duration_sec ?? 0}s` },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-center"
            >
              <div className="text-[11px] text-slate-400">{stat.label}</div>
              <div className="mt-1 text-lg font-bold text-white">{stat.val}</div>
            </div>
          ))}
        </section>

        {irregularityLog.length > 0 && (
          <section className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-300">
              Live Irregularity Events (Zero Video Stored)
            </h2>
            <ul className="space-y-1 font-mono text-xs text-amber-200">
              {irregularityLog.map((entry, idx) => (
                <li key={idx}>{entry}</li>
              ))}
            </ul>
          </section>
        )}

        {/* Interactive Code Replay */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <CodeReplay timeline={session.timeline} finalCode={session.code} />
        </section>

        {/* Defense Transcript */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <h2 className="mb-4 text-sm font-semibold text-white">
            Concept Defense Transcript
          </h2>
          {session.qa_transcript.length === 0 ? (
            <p className="text-xs text-slate-400">
              No voice/text defense responses were submitted for this session.
            </p>
          ) : (
            <div className="space-y-3">
              {session.qa_transcript.map((item, idx) => (
                <div
                  key={`${item.concept}-${idx}`}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs"
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-sky-300">
                      {item.concept}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${
                        item.status === "verified"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : item.status === "needs_clarity"
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      {item.status === "verified"
                        ? "Attempted · Correct"
                        : item.status === "needs_clarity"
                        ? "Attempted · Partial"
                        : item.answer && item.answer !== "(No selection)"
                        ? "Attempted · Incorrect"
                        : "Not Attempted"}{" "}
                      · {item.score}/100
                    </span>
                  </div>
                  <p className="font-medium text-white">Q: {item.question}</p>
                  <p className="mt-1.5 text-slate-300">A: {item.answer}</p>
                  <p className="mt-1.5 text-slate-500">Note: {item.feedback}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
