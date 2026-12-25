"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Code2,
  GitPullRequest,
  Loader2,
  Send,
  Sparkles,
} from "lucide-react";
import { CodeEditor } from "@/components/CodeEditor";
import { ProfileMenu } from "@/components/ProfileMenu";
import type {
  AuthUser,
  ConceptCheck,
  DefensePlan,
  QAEntry,
} from "@/lib/types";

const TOKEN_KEY = "skillpulse_auth_token_v1";
const SAMPLE_PR_URL = "https://github.com/toss/es-toolkit/pull/2248";

export default function VerifyPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [attemptCount, setAttemptCount] = useState(0);
  const [token, setToken] = useState<string | null>(null);

  const [mode, setMode] = useState<"pr" | "snippet">("pr");
  const [prUrl, setPrUrl] = useState("");
  const [fetchingPr, setFetchingPr] = useState(false);
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState("typescript");
  const [code, setCode] = useState("");
  const [loadedFiles, setLoadedFiles] = useState<string[]>([]);

  const [stage, setStage] = useState<"input" | "walkthrough" | "summary">("input");
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Camera-free, MCQ-free 3-step PR Ownership Walkthrough
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [defensePlan, setDefensePlan] = useState<DefensePlan | null>(null);
  const [qIndex, setQIndex] = useState(0);
  const [answerText, setAnswerText] = useState("");
  const [evaluating, setEvaluating] = useState(false);
  const [qaTranscript, setQaTranscript] = useState<QAEntry[]>([]);
  const [conceptChecks, setConceptChecks] = useState<ConceptCheck[]>([]);

  useEffect(() => {
    const saved = localStorage.getItem(TOKEN_KEY);
    const headers: HeadersInit = saved ? { Authorization: `Bearer ${saved}` } : {};
    fetch("/api/py/auth/me", { credentials: "include", headers, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) {
          setUser(d.user as AuthUser);
          setAttemptCount(Number(d.history?.attempt_count || 0));
          if (saved) setToken(saved);
        }
      })
      .catch(() => undefined);
  }, []);

  const handleFetchPr = async (overrideUrl?: string) => {
    const target = (overrideUrl ?? prUrl).trim();
    if (!target) return;
    setFetchingPr(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/py/verify/fetch-pr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Failed (HTTP ${res.status})`);
      setTitle(data.title);
      setLanguage(data.language || "code");
      setCode(data.code);
      setLoadedFiles(data.files || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not fetch PR.");
    } finally {
      setFetchingPr(false);
    }
  };

  const handleStartWalkthrough = async () => {
    if (!code.trim() || code.trim().length < 20) {
      setErrorMsg("Load a public PR diff or paste at least 20 characters of code.");
      return;
    }
    setStarting(true);
    setErrorMsg(null);
    try {
      const headers: HeadersInit = {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      const res = await fetch("/api/py/verify/start", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({
          title:
            title.trim() ||
            (mode === "pr" ? "Public PR Walkthrough" : "Own Code Walkthrough"),
          code,
          language,
          source_type: mode,
          source_url: mode === "pr" ? prUrl : null,
          cues: { camera_enabled: false, tab_switches: 0, large_paste_count: 0 },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Sign in required to start.");
      setSessionId(data.session_id);
      setDefensePlan(data.defense_plan);
      setConceptChecks(data.concept_checks);
      setQaTranscript([]);
      setQIndex(0);
      setAnswerText("");
      setStage("walkthrough");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not start walkthrough.");
    } finally {
      setStarting(false);
    }
  };

  const activeQuestion = defensePlan?.questions?.[qIndex] || null;

  const handleSubmitResponse = async () => {
    if (!sessionId || !activeQuestion || !answerText.trim() || evaluating) return;
    setEvaluating(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/py/sessions/${sessionId}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question_id: activeQuestion.id,
          answer: answerText.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not evaluate response.");
      setQaTranscript(data.qa_transcript);
      setConceptChecks(data.concept_checks);
      setAnswerText("");

      const nextIdx = qIndex + 1;
      if (nextIdx < (defensePlan?.questions?.length || 0)) {
        setQIndex(nextIdx);
      } else {
        await fetch(`/api/py/sessions/${sessionId}/finalize`, { method: "POST" }).catch(
          () => undefined
        );
        setStage("summary");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error evaluating response.");
    } finally {
      setEvaluating(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/py/auth/logout", { method: "POST", credentials: "include" }).catch(
      () => undefined
    );
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setToken(null);
  };

  const avgUnderstanding = qaTranscript.length
    ? Math.round(
        qaTranscript.reduce((sum, item) => sum + (item.score || 0), 0) /
          qaTranscript.length
      )
    : 0;

  return (
    <main className="min-h-screen bg-[#090d16] px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Home
            </Link>
            <span className="text-slate-700">|</span>
            <h1 className="text-sm font-bold text-white">
              PR &amp; Code <span className="text-emerald-400">Walkthrough</span>
            </h1>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-medium text-emerald-300">
              No Camera · No MCQs
            </span>
          </div>
          {user ? (
            <ProfileMenu
              user={user}
              attemptCount={attemptCount}
              onSignOut={handleLogout}
            />
          ) : (
            <Link
              href="/assess"
              className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950"
            >
              Sign In
            </Link>
          )}
        </header>

        {errorMsg && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {stage === "input" && (
          <div className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <div>
              <h2 className="text-xl font-bold text-white">
                Camera-Free PR &amp; Code Ownership Walkthrough
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Completely distinct from our proctored coding exam: paste any{" "}
                <strong className="text-slate-200">public GitHub PR</strong> or{" "}
                <strong className="text-slate-200">private snippet</strong> (any
                language) to get 3 open line-pinned prompts —{" "}
                <span className="text-emerald-300">Explain This Change</span>,{" "}
                <span className="text-sky-300">Predict Edge-Case Behavior</span>, and{" "}
                <span className="text-violet-300">Requirement Twist</span>.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setMode("pr")}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-medium ${
                  mode === "pr"
                    ? "border-emerald-400 bg-emerald-500/15 text-emerald-200"
                    : "border-slate-700 bg-slate-950 text-slate-400"
                }`}
              >
                <GitPullRequest className="h-3.5 w-3.5" />
                Public GitHub PR
              </button>
              <button
                type="button"
                onClick={() => setMode("snippet")}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-medium ${
                  mode === "snippet"
                    ? "border-emerald-400 bg-emerald-500/15 text-emerald-200"
                    : "border-slate-700 bg-slate-950 text-slate-400"
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Private Code Snippet
              </button>
            </div>

            {mode === "pr" && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <input
                    value={prUrl}
                    onChange={(e) => setPrUrl(e.target.value)}
                    placeholder="https://github.com/owner/repo/pull/123"
                    className="min-w-[260px] flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => void handleFetchPr()}
                    disabled={fetchingPr || !prUrl.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
                  >
                    {fetchingPr && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Fetch PR Diff
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPrUrl(SAMPLE_PR_URL);
                    void handleFetchPr(SAMPLE_PR_URL);
                  }}
                  className="text-[11px] font-medium text-emerald-400 hover:underline"
                >
                  Try real public PR: toss/es-toolkit #2248
                </button>
                {loadedFiles.length > 0 && (
                  <p className="text-[11px] text-emerald-300">
                    Loaded {loadedFiles.length} file(s): {loadedFiles.join(", ")}
                  </p>
                )}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-slate-400">Title / Context</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Fix decimal rounding precision in round()"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                >
                  <option value="typescript">TypeScript</option>
                  <option value="javascript">JavaScript</option>
                  <option value="python">Python</option>
                  <option value="go">Go</option>
                  <option value="java">Java</option>
                  <option value="cpp">C++</option>
                  <option value="rust">Rust</option>
                </select>
              </div>
            </div>

            <CodeEditor value={code} onChange={setCode} minHeight={230} />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                No camera · No countdown · No MCQs · Works on any language
              </span>
              <button
                type="button"
                onClick={handleStartWalkthrough}
                disabled={starting || !code.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {starting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {starting ? "Inspecting Diff..." : "Generate 3 Walkthrough Prompts"}
              </button>
            </div>
          </div>
        )}

        {stage === "walkthrough" && activeQuestion && (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-6">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-semibold text-white">{title || "Submitted Diff"}</span>
                <span className="text-emerald-300">
                  Lines {activeQuestion.line_start}–{activeQuestion.line_end} highlighted
                </span>
              </div>
              <CodeEditor
                value={code}
                onChange={() => undefined}
                readOnly
                highlightRange={{
                  start: activeQuestion.line_start,
                  end: activeQuestion.line_end,
                }}
              />
            </div>

            <div className="space-y-4 lg:col-span-6">
              <div className="flex gap-2">
                {(defensePlan?.questions || []).map((q, idx) => (
                  <div
                    key={q.id}
                    className={`flex-1 rounded-lg border px-2.5 py-2 text-[10px] font-medium ${
                      idx < qaTranscript.length
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                        : idx === qIndex
                        ? "border-sky-400 bg-sky-500/15 text-sky-200"
                        : "border-slate-800 bg-slate-900 text-slate-500"
                    }`}
                  >
                    Step {idx + 1}: {q.concept}
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/80 p-5">
                <span className="inline-block rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  {activeQuestion.concept}
                </span>
                <p className="mt-3 text-base font-medium leading-relaxed text-white">
                  {activeQuestion.question}
                </p>

                <textarea
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  rows={5}
                  placeholder="Write your clear engineering explanation (no timer pressure)..."
                  className="mt-4 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white outline-none focus:border-emerald-500"
                />

                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleSubmitResponse()}
                    disabled={evaluating || !answerText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {evaluating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    {evaluating
                      ? "Reviewing..."
                      : qIndex + 1 === (defensePlan?.questions.length || 0)
                      ? "Finish Walkthrough"
                      : "Save & Next Prompt"}
                  </button>
                </div>
              </div>

              {qaTranscript.length > 0 && (
                <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                  <div className="text-xs font-semibold text-slate-300">
                    Completed Prompts ({qaTranscript.length}/3)
                  </div>
                  {qaTranscript.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs"
                    >
                      <div className="flex justify-between">
                        <span className="font-semibold text-emerald-300">
                          {item.concept}
                        </span>
                        <span className="text-slate-300">{item.score}/100</span>
                      </div>
                      <p className="mt-1 text-slate-400">{item.feedback}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {stage === "summary" && (
          <div className="space-y-5 rounded-2xl border border-emerald-500/30 bg-slate-900/80 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Code Ownership Walkthrough Complete
                </div>
                <h2 className="mt-2 text-2xl font-bold text-white">{title}</h2>
                <p className="text-xs text-slate-400">
                  Language: {language} · Camera-free · No cheating labels applied
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 px-5 py-3 text-center">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">
                  Understanding Score
                </div>
                <div className="text-3xl font-extrabold text-white">
                  {avgUnderstanding}
                  <span className="text-base text-slate-500">/100</span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {qaTranscript.map((item, idx) => (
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

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  setStage("input");
                  setCode("");
                  setTitle("");
                  setPrUrl("");
                  setLoadedFiles([]);
                  setQaTranscript([]);
                }}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Walk Through Another PR / Snippet
              </button>
              <Link
                href="/"
                className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-white hover:bg-slate-700"
              >
                Back to Home
              </Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
