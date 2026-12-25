"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Code2,
  GitPullRequest,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { CodeEditor } from "@/components/CodeEditor";
import { FaceMeshPanel } from "@/components/FaceMeshPanel";
import { ProfileMenu } from "@/components/ProfileMenu";
import type {
  AttentionCues,
  AuthUser,
  ConceptCheck,
  DefensePlan,
  QAEntry,
  TrustCard,
} from "@/lib/types";

const TOKEN_KEY = "skillpulse_auth_token_v1";
const SAMPLE_PR_URL = "https://github.com/toss/es-toolkit/pull/2248";

export default function VerifyPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [attemptCount, setAttemptCount] = useState(0);
  const [token, setToken] = useState<string | null>(null);

  const [mode, setMode] = useState<"pr" | "snippet">("pr");
  const [prUrl, setPrUrl] = useState("");
  const [fetchingPr, setFetchingPr] = useState(false);
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState("python");
  const [code, setCode] = useState("");
  const [loadedFiles, setLoadedFiles] = useState<string[]>([]);

  const [stage, setStage] = useState<"input" | "defense">("input");
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Local 478-pt Face Mesh cues (zero video uploaded)
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cues, setCues] = useState<AttentionCues>({
    tab_switches: 0,
    large_paste_count: 0,
    max_paste_chars: 0,
    offscreen_gaze_sec: 0,
    second_face_events: 0,
    head_turn_spikes: 0,
    camera_enabled: false,
    duration_sec: 0,
    irregularity_log: [],
  });
  const [irregularityLog, setIrregularityLog] = useState<string[]>([]);

  // Defense state (30s single MCQ + 30s multi-select MCQ + 60s text)
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [defensePlan, setDefensePlan] = useState<DefensePlan | null>(null);
  const [qIndex, setQIndex] = useState(0);
  const [qTimeLeft, setQTimeLeft] = useState(30);
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [answerText, setAnswerText] = useState("");
  const [evaluating, setEvaluating] = useState(false);
  const [qaTranscript, setQaTranscript] = useState<QAEntry[]>([]);
  const [conceptChecks, setConceptChecks] = useState<ConceptCheck[]>([]);
  const [trustCard, setTrustCard] = useState<TrustCard | null>(null);
  const qAutoRef = useRef<number>(-1);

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

  const pushIrregularity = useCallback((msg: string) => {
    const stamp = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    setIrregularityLog((prev) => [...prev.slice(-14), `${stamp} · ${msg}`]);
  }, []);

  useEffect(() => {
    if (stage !== "defense") return;
    const onVis = () => {
      if (document.hidden) {
        setCues((p) => ({ ...p, tab_switches: p.tab_switches + 1 }));
        pushIrregularity("Tab switched away");
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [stage, pushIrregularity]);

  const handleFaceMetrics = useCallback(
    (delta: {
      offscreenSecDelta: number;
      secondFace: boolean;
      headTurnSpike: boolean;
      direction?: "LEFT" | "RIGHT" | "UP" | "DOWN" | "MISSING";
      yawDelta?: number;
      pitchDelta?: number;
    }) => {
      if (stage !== "defense") return;
      setCues((prev) => {
        if (delta.headTurnSpike) {
          const dir = delta.direction || "AWAY";
          pushIrregularity(
            dir === "MISSING"
              ? "No face visible in camera"
              : dir === "DOWN" || dir === "UP"
              ? `Looked ${dir} (pitch ${delta.pitchDelta ?? 0}°)`
              : `Looked ${dir} (yaw ${delta.yawDelta ?? 0}°)`
          );
        }
        if (delta.secondFace) pushIrregularity("2+ faces detected in frame");
        return {
          ...prev,
          offscreen_gaze_sec: prev.offscreen_gaze_sec + delta.offscreenSecDelta,
          second_face_events: prev.second_face_events + (delta.secondFace ? 1 : 0),
          head_turn_spikes: prev.head_turn_spikes + (delta.headTurnSpike ? 1 : 0),
          camera_enabled: true,
        };
      });
    },
    [stage, pushIrregularity]
  );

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

  const handleStartDefense = async () => {
    if (!user) {
      router.push("/assess");
      return;
    }
    if (!code.trim() || code.trim().length < 20) {
      setErrorMsg("Please load a public PR diff or paste at least 20 characters of code.");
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
          title: title.trim() || (mode === "pr" ? "Public PR Review" : "Own Code Snippet"),
          code,
          language,
          source_type: mode,
          source_url: mode === "pr" ? prUrl : null,
          cues: { ...cues, irregularity_log: irregularityLog },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Could not start (HTTP ${res.status})`);
      setSessionId(data.session_id);
      setDefensePlan(data.defense_plan);
      setConceptChecks(data.concept_checks);
      setTrustCard(data.trust_card);
      setQIndex(0);
      setSelectedIndices([]);
      setAnswerText("");
      qAutoRef.current = -1;
      setQTimeLeft(data.defense_plan?.questions?.[0]?.time_limit_sec || 30);
      setStage("defense");
      setCameraEnabled(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to start defense.");
    } finally {
      setStarting(false);
    }
  };

  const activeQuestion = defensePlan?.questions?.[qIndex] || null;
  const allDone =
    Boolean(defensePlan) && qaTranscript.length >= (defensePlan?.questions?.length || 0);

  const handleSubmitAnswer = useCallback(
    async (allowEmpty = false) => {
      if (!sessionId || !activeQuestion || evaluating) return;
      const isMcq =
        activeQuestion.type === "single_mcq" || activeQuestion.type === "multi_mcq";
      if (!allowEmpty) {
        if (isMcq && selectedIndices.length === 0) return;
        if (!isMcq && !answerText.trim()) return;
      }
      setEvaluating(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`/api/py/sessions/${sessionId}/answer`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question_id: activeQuestion.id,
            answer: isMcq ? "" : answerText.trim(),
            selected_indices: isMcq ? selectedIndices : undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Evaluation failed");
        setQaTranscript(data.qa_transcript);
        setConceptChecks(data.concept_checks);
        setTrustCard(data.trust_card);
        setSelectedIndices([]);
        setAnswerText("");
        const nextIdx = qIndex + 1;
        if (nextIdx < (defensePlan?.questions?.length || 0)) {
          setQIndex(nextIdx);
          setQTimeLeft(defensePlan?.questions?.[nextIdx]?.time_limit_sec || 30);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Error grading answer.");
      } finally {
        setEvaluating(false);
      }
    },
    [sessionId, activeQuestion, evaluating, selectedIndices, answerText, qIndex, defensePlan]
  );

  useEffect(() => {
    if (stage !== "defense" || !activeQuestion || allDone || evaluating) return;
    const t = setInterval(() => {
      setQTimeLeft((prev) => {
        if (prev <= 1) {
          if (qAutoRef.current !== qIndex) {
            qAutoRef.current = qIndex;
            void handleSubmitAnswer(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [stage, activeQuestion, allDone, evaluating, qIndex, handleSubmitAnswer]);

  const handleOpenReport = async () => {
    if (!sessionId) return;
    setCameraEnabled(false);
    await fetch(`/api/py/sessions/${sessionId}/finalize`, { method: "POST" }).catch(
      () => undefined
    );
    router.push(`/report/${sessionId}`);
  };

  const handleLogout = async () => {
    await fetch("/api/py/auth/logout", { method: "POST", credentials: "include" }).catch(
      () => undefined
    );
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setToken(null);
  };

  const toggleOpt = (idx: number) => {
    if (!activeQuestion) return;
    if (activeQuestion.type === "single_mcq") setSelectedIndices([idx]);
    else
      setSelectedIndices((p) =>
        p.includes(idx) ? p.filter((i) => i !== idx) : [...p, idx]
      );
  };

  const fmtTime = (sec: number) =>
    `${Math.floor(sec / 60).toString().padStart(2, "0")}:${(sec % 60)
      .toString()
      .padStart(2, "0")}`;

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
              Verify Any <span className="text-sky-400">PR / Code Snippet</span>
            </h1>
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
              Sign In Required
            </Link>
          )}
        </header>

        {errorMsg && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {stage === "input" ? (
          <div className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <div>
              <h2 className="text-xl font-bold text-white">
                Prove You Wrote Your Own Code — Any Language
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Unlike execution-only tools that fail on async or backend PRs, SkillPulse
                fetches your real diff (or pasted private snippet) and generates a 2-minute
                timed defense tied to your exact lines.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setMode("pr")}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-medium ${
                  mode === "pr"
                    ? "border-sky-400 bg-sky-500/15 text-sky-200"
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
                    ? "border-sky-400 bg-sky-500/15 text-sky-200"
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
                    className="min-w-[260px] flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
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
                  className="text-[11px] font-medium text-sky-400 hover:underline"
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
                <label className="mb-1 block text-xs text-slate-400">Title / Claim</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Fixed decimal rounding bug in round()"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-sky-500"
                >
                  <option value="python">Python</option>
                  <option value="javascript">JavaScript</option>
                  <option value="typescript">TypeScript</option>
                  <option value="go">Go</option>
                  <option value="java">Java</option>
                  <option value="cpp">C++</option>
                  <option value="rust">Rust</option>
                </select>
              </div>
            </div>

            <CodeEditor
              value={code}
              onChange={setCode}
              minHeight={220}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                Diffs capped at 200 lines · Zero untrusted code executed on server
              </span>
              <button
                type="button"
                onClick={handleStartDefense}
                disabled={starting || !code.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                {starting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {user
                  ? starting
                    ? "Generating Custom Defense..."
                    : "Start 2-Min Ownership Defense"
                  : "Sign In to Start"}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <FaceMeshPanel
                enabled={cameraEnabled}
                onToggle={setCameraEnabled}
                onMetrics={handleFaceMetrics}
                offscreenSec={cues.offscreen_gaze_sec}
                secondFaceEvents={cues.second_face_events}
                headTurnSpikes={cues.head_turn_spikes}
                irregularityLog={irregularityLog}
              />
              <CodeEditor
                value={code}
                onChange={() => undefined}
                readOnly
                highlightRange={
                  activeQuestion
                    ? { start: activeQuestion.line_start, end: activeQuestion.line_end }
                    : null
                }
              />
            </div>

            <div className="space-y-4 lg:col-span-7">
              {activeQuestion && !allDone ? (
                <div className="rounded-2xl border border-violet-500/30 bg-slate-900/80 p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-medium text-violet-300">
                      Question {qIndex + 1} of {defensePlan?.questions.length} ·{" "}
                      {activeQuestion.concept}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-950 px-2.5 py-1 font-mono text-xs text-sky-300">
                      <Clock className="h-3.5 w-3.5" />
                      {fmtTime(qTimeLeft)}
                    </span>
                  </div>
                  <p className="text-base font-medium text-white">
                    {activeQuestion.question}
                  </p>

                  {activeQuestion.type === "single_mcq" ||
                  activeQuestion.type === "multi_mcq" ? (
                    <div className="mt-4 space-y-2">
                      {(activeQuestion.options || []).map((opt, idx) => {
                        const checked = selectedIndices.includes(idx);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => toggleOpt(idx)}
                            className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm ${
                              checked
                                ? "border-sky-400 bg-sky-500/15 text-white"
                                : "border-slate-700 bg-slate-950 text-slate-300"
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border text-[10px] ${
                                activeQuestion.type === "single_mcq"
                                  ? "rounded-full"
                                  : "rounded"
                              } ${
                                checked
                                  ? "border-sky-400 bg-sky-400 text-slate-950"
                                  : "border-slate-500"
                              }`}
                            >
                              {checked ? "✓" : ""}
                            </span>
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <textarea
                      value={answerText}
                      onChange={(e) => setAnswerText(e.target.value)}
                      rows={4}
                      placeholder="Explain your exact lines and edge case in 1–2 sentences..."
                      className="mt-4 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white outline-none focus:border-sky-500"
                    />
                  )}

                  <div className="mt-4 flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleSubmitAnswer(false)}
                      disabled={
                        evaluating ||
                        (activeQuestion.type === "text"
                          ? !answerText.trim()
                          : selectedIndices.length === 0)
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-5 py-2 text-xs font-semibold text-slate-950 disabled:opacity-50"
                    >
                      {evaluating ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      {qIndex + 1 === (defensePlan?.questions.length || 0)
                        ? "Submit & Finish"
                        : "Submit & Next"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center">
                  <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-emerald-400" />
                  <h3 className="text-lg font-bold text-white">
                    Ownership Defense Complete
                  </h3>
                  <button
                    type="button"
                    onClick={handleOpenReport}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Open Trust Card
                  </button>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                {conceptChecks.map((c) => (
                  <div
                    key={c.concept}
                    className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 text-[11px] text-slate-300"
                  >
                    <div className="font-semibold text-white">{c.concept}</div>
                    <div className="mt-0.5 text-slate-400">
                      {c.status === "verified"
                        ? "Attempted · Correct"
                        : c.status === "needs_clarity"
                        ? "Attempted · Partial"
                        : "Not Attempted"}
                    </div>
                  </div>
                ))}
              </div>
              {trustCard && (
                <div className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-300">
                  <Camera className="h-3.5 w-3.5 text-emerald-400" />
                  Live Score: <strong className="text-white">{trustCard.total_score}/100</strong>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
