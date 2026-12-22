"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { CodeReplay } from "@/components/CodeReplay";
import type { SessionRecord } from "@/lib/types";

export default function ReportPage() {
  const params = useParams<{ id: string }>();
  const sessionId = params?.id || "";
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string>("");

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

  const copyText = (value: string, label: string) => {
    navigator.clipboard?.writeText(value).catch(() => undefined);
    setCopied(label);
    setTimeout(() => setCopied(""), 1800);
  };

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
  const badgeStyle =
    tc.level_code === "strong"
      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
      : tc.level_code === "followup"
      ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
      : "border-rose-500/40 bg-rose-500/15 text-rose-300";

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://your-app.vercel.app";
  const shareUrl = `${origin}/report/${session.id}`;
  const curlCmd = `curl -s ${origin}/api/py/sessions/${session.id}/export`;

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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyText(shareUrl, "link")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
            >
              <Copy className="h-3.5 w-3.5" />
              {copied === "link" ? "Link Copied!" : "Share Link"}
            </button>
            <a
              href={`/api/py/sessions/${session.id}/export`}
              download={`skillpulse-${session.id}.json`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
            >
              <Download className="h-3.5 w-3.5" />
              ATS JSON
            </a>
          </div>
        </header>

        {/* Hero Summary */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${badgeStyle}`}>
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {tc.level}
                </span>
                <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300">
                  {session.track}
                </span>
              </div>
              <h1 className="text-2xl font-bold text-white">
                {session.candidate_label}
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Challenge: <span className="text-slate-200">{session.problem_title}</span>{" "}
                · Public {session.public_passed}/{session.public_total} · Hidden{" "}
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
                    style={{ width: `${Math.round((bar.val / bar.max) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Neutral Plain-English Reasons */}
          <div className="mt-6 rounded-xl border border-slate-800/80 bg-slate-950/50 p-4">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Evidence &amp; Context (Candidate sees the exact same report)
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
            {
              label: "Duration",
              val: `${session.cues.duration_sec ?? 0}s`,
            },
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
                      {item.status.replace("_", " ")} · {item.score}/100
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

        {/* ATS curl snippet */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Terminal className="h-4 w-4 text-sky-400" />
              ATS / Recruiter API Export (zero biometric data)
            </div>
            <button
              type="button"
              onClick={() => copyText(curlCmd, "curl")}
              className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
            >
              {copied === "curl" ? "Copied!" : "Copy curl"}
            </button>
          </div>
          <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-sky-300">
            {curlCmd}
          </pre>
        </section>
      </div>
    </main>
  );
}
