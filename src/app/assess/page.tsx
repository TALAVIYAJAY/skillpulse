"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  XCircle,
} from "lucide-react";
import { CodeEditor } from "@/components/CodeEditor";
import { FaceMeshPanel } from "@/components/FaceMeshPanel";
import { runTestsInWorker } from "@/lib/test-runner";
import { hasSpeechRecognition, speakQuestion, stopSpeaking } from "@/lib/voice";
import type {
  AttentionCues,
  ConceptCheck,
  DefensePlan,
  ProblemPayload,
  QAEntry,
  TestResult,
  TimelineEvent,
  TrustCard,
} from "@/lib/types";

const ATTEMPTED_KEY = "skillpulse_attempted_problems_v1";

function loadAttempted(): string[] {
  try {
    const raw = localStorage.getItem(ATTEMPTED_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function saveAttempted(id: string) {
  try {
    const prev = loadAttempted();
    if (!prev.includes(id)) {
      localStorage.setItem(ATTEMPTED_KEY, JSON.stringify([...prev, id]));
    }
  } catch {
    // ignore
  }
}

export default function AssessPage() {
  const router = useRouter();
  const [stage, setStage] = useState<"coding" | "defense">("coding");
  const [loadingProblem, setLoadingProblem] = useState(true);
  const [problem, setProblem] = useState<ProblemPayload | null>(null);
  const [candidateLabel, setCandidateLabel] = useState("");
  const [code, setCode] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);

  // Tests
  const [runningTests, setRunningTests] = useState(false);
  const [publicResults, setPublicResults] = useState<TestResult[] | null>(null);
  const [hiddenSummary, setHiddenSummary] = useState<{
    passed: number;
    total: number;
  } | null>(null);

  // Local cues (zero video stored)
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
  });
  const timelineRef = useRef<TimelineEvent[]>([]);
  const lastSnapshotCodeRef = useRef<string>("");
  const startMsRef = useRef<number>(Date.now());
  const gazeLoggedRef = useRef<boolean>(false);

  // Stage 2: Voice Concept Defense
  const [submitting, setSubmitting] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [defensePlan, setDefensePlan] = useState<DefensePlan | null>(null);
  const [qIndex, setQIndex] = useState(0);
  const [answerText, setAnswerText] = useState("");
  const [evaluating, setEvaluating] = useState(false);
  const [qaTranscript, setQaTranscript] = useState<QAEntry[]>([]);
  const [conceptChecks, setConceptChecks] = useState<ConceptCheck[]>([]);
  const [trustCard, setTrustCard] = useState<TrustCard | null>(null);
  const [voiceSource, setVoiceSource] = useState<string>("");
  const [listening, setListening] = useState(false);
  const [sttSupported, setSttSupported] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  const pushEvent = useCallback((ev: Omit<TimelineEvent, "t">) => {
    const t = Math.max(0, Math.round((Date.now() - startMsRef.current) / 1000));
    timelineRef.current = [...timelineRef.current.slice(-29), { t, ...ev }];
  }, []);

  const fetchRandomProblem = useCallback(async () => {
    setLoadingProblem(true);
    setErrorMsg(null);
    setPublicResults(null);
    setHiddenSummary(null);
    stopSpeaking();
    try {
      const res = await fetch("/api/py/problems/random", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exclude_ids: loadAttempted() }),
      });
      if (!res.ok) throw new Error(`Failed to load challenge (HTTP ${res.status})`);
      const data = (await res.json()) as ProblemPayload;
      setProblem(data);
      setCode(data.starter_code);
      lastSnapshotCodeRef.current = data.starter_code;
      startMsRef.current = Date.now();
      gazeLoggedRef.current = false;
      setElapsedSec(0);
      setCues({
        tab_switches: 0,
        large_paste_count: 0,
        max_paste_chars: 0,
        offscreen_gaze_sec: 0,
        second_face_events: 0,
        head_turn_spikes: 0,
        camera_enabled: cameraEnabled,
        duration_sec: 0,
      });
      timelineRef.current = [
        { t: 0, event: "session_started", code: data.starter_code },
      ];
      setStage("coding");
      setSessionId(null);
      setDefensePlan(null);
      setQaTranscript([]);
      setConceptChecks([]);
      setTrustCard(null);
      setQIndex(0);
      setAnswerText("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load problem.");
    } finally {
      setLoadingProblem(false);
    }
  }, [cameraEnabled]);

  useEffect(() => {
    setSttSupported(hasSpeechRecognition());
    fetchRandomProblem();
    return () => {
      stopSpeaking();
      try {
        recognitionRef.current?.stop?.();
      } catch {
        // ignore
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Timer + periodic lightweight code snapshot (every 20s if changed).
  useEffect(() => {
    if (stage !== "coding" || loadingProblem) return;
    const interval = setInterval(() => {
      const sec = Math.max(0, Math.round((Date.now() - startMsRef.current) / 1000));
      setElapsedSec(sec);
      if (sec > 0 && sec % 20 === 0 && code !== lastSnapshotCodeRef.current) {
        lastSnapshotCodeRef.current = code;
        pushEvent({ event: "snapshot", code });
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [stage, loadingProblem, code, pushEvent]);

  // Tab switch listener during Stage 1.
  useEffect(() => {
    if (stage !== "coding") return;
    const onVisibility = () => {
      if (document.hidden) {
        setCues((prev) => ({ ...prev, tab_switches: prev.tab_switches + 1 }));
        pushEvent({ event: "tab_switch", note: "Browser tab lost focus" });
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [stage, pushEvent]);

  const handleFaceMetrics = useCallback(
    (delta: {
      offscreenSecDelta: number;
      secondFace: boolean;
      headTurnSpike: boolean;
    }) => {
      if (stage !== "coding") return;
      setCues((prev) => {
        const nextOff = prev.offscreen_gaze_sec + delta.offscreenSecDelta;
        if (!gazeLoggedRef.current && nextOff >= 8) {
          gazeLoggedRef.current = true;
          pushEvent({
            event: "off_screen_gaze",
            note: `Prolonged off-screen gaze (${nextOff.toFixed(1)}s)`,
          });
        }
        if (delta.secondFace) {
          pushEvent({
            event: "second_face",
            note: "Local mesh detected 2+ faces",
          });
        }
        return {
          ...prev,
          offscreen_gaze_sec: nextOff,
          second_face_events: prev.second_face_events + (delta.secondFace ? 1 : 0),
          head_turn_spikes: prev.head_turn_spikes + (delta.headTurnSpike ? 1 : 0),
          camera_enabled: true,
        };
      });
    },
    [stage, pushEvent]
  );

  const handleLargePaste = useCallback(
    (chars: number) => {
      setCues((prev) => ({
        ...prev,
        large_paste_count: prev.large_paste_count + 1,
        max_paste_chars: Math.max(prev.max_paste_chars, chars),
      }));
      setTimeout(() => {
        pushEvent({
          event: "paste_burst",
          note: `Pasted ${chars} chars in 1 event`,
          code,
        });
      }, 60);
    },
    [pushEvent, code]
  );

  const handleRunPublicTests = async () => {
    if (!problem) return;
    setRunningTests(true);
    setErrorMsg(null);
    const results = await runTestsInWorker(
      code,
      problem.function_name,
      problem.public_tests
    );
    setPublicResults(results);
    const passed = results.filter((r) => r.passed).length;
    pushEvent({
      event: passed === results.length ? "test_passed" : "test_failed",
      note: `Public ${passed}/${results.length} passed`,
      code,
    });
    setRunningTests(false);
  };

  const handleSubmitAndStartDefense = async () => {
    if (!problem) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const pubRes = await runTestsInWorker(
        code,
        problem.function_name,
        problem.public_tests
      );
      const hidRes = await runTestsInWorker(
        code,
        problem.function_name,
        problem.hidden_tests
      );
      setPublicResults(pubRes);
      const pubPassed = pubRes.filter((r) => r.passed).length;
      const hidPassed = hidRes.filter((r) => r.passed).length;
      setHiddenSummary({ passed: hidPassed, total: hidRes.length });

      pushEvent({
        event: hidPassed === hidRes.length ? "test_passed" : "test_failed",
        note: `Public ${pubPassed}/${pubRes.length} · Hidden ${hidPassed}/${hidRes.length}`,
        code,
      });

      const finalCues: AttentionCues = {
        ...cues,
        camera_enabled: cameraEnabled,
        duration_sec: Math.max(
          1,
          Math.round((Date.now() - startMsRef.current) / 1000)
        ),
      };

      const res = await fetch("/api/py/sessions/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidate_label: candidateLabel.trim() || "Anonymous Candidate",
          problem_id: problem.id,
          language: "javascript",
          code,
          public_passed: pubPassed,
          public_total: pubRes.length,
          hidden_passed: hidPassed,
          hidden_total: hidRes.length,
          cues: finalCues,
          timeline: timelineRef.current,
        }),
      });
      if (!res.ok) throw new Error(`Submit failed (HTTP ${res.status})`);
      const data = await res.json();
      saveAttempted(problem.id);
      setSessionId(data.session_id);
      setDefensePlan(data.defense_plan);
      setConceptChecks(data.concept_checks);
      setTrustCard(data.trust_card);
      setStage("defense");
      setQIndex(0);
      setCameraEnabled(false);

      const firstQ = data.defense_plan?.questions?.[0]?.question;
      if (firstQ) {
        const src = await speakQuestion(firstQ);
        setVoiceSource(src);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleMic = () => {
    const w = window as unknown as Record<string, any>;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) return;

    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    stopSpeaking();
    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.interimResults = true;
    rec.continuous = true;
    rec.onresult = (event: any) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript + " ";
      }
      setAnswerText(transcript.trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const activeQuestion = defensePlan?.questions?.[qIndex] || null;
  const allQuestionsAnswered =
    Boolean(defensePlan) &&
    qaTranscript.length >= (defensePlan?.questions?.length || 0);

  const handleSubmitAnswer = async () => {
    if (!sessionId || !activeQuestion || !answerText.trim()) return;
    setEvaluating(true);
    setErrorMsg(null);
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
    }

    try {
      const res = await fetch(`/api/py/sessions/${sessionId}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question_id: activeQuestion.id,
          answer: answerText.trim(),
        }),
      });
      if (!res.ok) throw new Error(`Evaluation failed (HTTP ${res.status})`);
      const data = await res.json();
      setQaTranscript(data.qa_transcript);
      setConceptChecks(data.concept_checks);
      setTrustCard(data.trust_card);
      setAnswerText("");

      const nextIdx = qIndex + 1;
      const total = defensePlan?.questions?.length || 0;
      if (nextIdx < total) {
        setQIndex(nextIdx);
        const nextQ = defensePlan?.questions?.[nextIdx]?.question;
        if (nextQ) {
          const src = await speakQuestion(nextQ);
          setVoiceSource(src);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not evaluate answer.");
    } finally {
      setEvaluating(false);
    }
  };

  const handleOpenReport = async () => {
    if (!sessionId) return;
    stopSpeaking();
    await fetch(`/api/py/sessions/${sessionId}/finalize`, { method: "POST" }).catch(
      () => undefined
    );
    router.push(`/report/${sessionId}`);
  };

  const fmtTime = (sec: number) =>
    `${Math.floor(sec / 60)
      .toString()
      .padStart(2, "0")}:${(sec % 60).toString().padStart(2, "0")}`;

  return (
    <main className="min-h-screen bg-[#090d16] px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-7xl">
        {/* Top bar */}
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3">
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
              Skill<span className="text-sky-400">Pulse</span> Studio
            </h1>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                stage === "coding"
                  ? "border-sky-500/30 bg-sky-500/10 text-sky-300"
                  : "border-violet-500/30 bg-violet-500/10 text-violet-300"
              }`}
            >
              {stage === "coding" ? "Stage 1 · Coding" : "Stage 2 · Voice Defense"}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {stage === "coding" && (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-2.5 py-1 font-mono text-xs text-slate-300">
                  <Clock className="h-3.5 w-3.5 text-sky-400" />
                  {fmtTime(elapsedSec)}
                </span>
                <button
                  type="button"
                  onClick={fetchRandomProblem}
                  disabled={loadingProblem}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  New Random Test
                </button>
              </>
            )}
            {stage === "defense" && sessionId && (
              <button
                type="button"
                onClick={handleOpenReport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                View Trust Card
              </button>
            )}
          </div>
        </header>

        {errorMsg && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {loadingProblem ? (
          <div className="flex h-64 items-center justify-center gap-2 text-sm text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
            Picking a random unseen practical challenge...
          </div>
        ) : stage === "coding" && problem ? (
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left column: Prompt + Attention panel */}
            <div className="space-y-4 lg:col-span-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-300">
                    {problem.track}
                  </span>
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                    {problem.difficulty} · ~{problem.estimated_minutes} min
                  </span>
                  <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] text-violet-300">
                    {problem.hidden_test_count} Hidden Tests
                  </span>
                </div>
                <h2 className="text-lg font-bold text-white">{problem.title}</h2>
                <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-300">
                  {problem.description}
                </p>

                <div className="mt-4">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Constraints
                  </h3>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-400">
                    {problem.constraints.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 border-t border-slate-800 pt-3">
                  <label className="mb-1 block text-[11px] font-medium text-slate-400">
                    Candidate Label (optional, shown on report)
                  </label>
                  <input
                    value={candidateLabel}
                    onChange={(e) => setCandidateLabel(e.target.value)}
                    placeholder="e.g. Alex Chen"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <FaceMeshPanel
                enabled={cameraEnabled}
                onToggle={setCameraEnabled}
                onMetrics={handleFaceMetrics}
                offscreenSec={cues.offscreen_gaze_sec}
                secondFaceEvents={cues.second_face_events}
                headTurnSpikes={cues.head_turn_spikes}
              />

              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-[11px]">
                <div>
                  <span className="text-slate-500">Tab Switches: </span>
                  <span className="font-semibold text-slate-200">
                    {cues.tab_switches}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Large Pastes: </span>
                  <span
                    className={`font-semibold ${
                      cues.large_paste_count > 0 ? "text-amber-300" : "text-slate-200"
                    }`}
                  >
                    {cues.large_paste_count}
                  </span>
                </div>
              </div>
            </div>

            {/* Right column: Editor + Tests */}
            <div className="space-y-4 lg:col-span-8">
              <CodeEditor
                value={code}
                onChange={setCode}
                onLargePaste={handleLargePaste}
                minHeight={390}
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] text-slate-500">
                  Runs in an isolated browser Web Worker · 0 AI calls while coding
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleRunPublicTests}
                    disabled={runningTests || submitting}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
                  >
                    {runningTests ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5 text-sky-400" />
                    )}
                    Run Public Tests
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitAndStartDefense}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                  >
                    {submitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {submitting
                      ? "Checking Hidden Tests..."
                      : "Submit & Start Voice Defense"}
                  </button>
                </div>
              </div>

              {/* Public Test Output */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white">
                    Public Test Cases ({problem.public_tests.length})
                  </h3>
                  {hiddenSummary && (
                    <span className="text-[11px] font-medium text-violet-300">
                      Hidden tests: {hiddenSummary.passed}/{hiddenSummary.total} passed
                    </span>
                  )}
                </div>
                <div className="space-y-2">
                  {problem.public_tests.map((tc, i) => {
                    const res = publicResults?.[i];
                    return (
                      <div
                        key={tc.name}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          {res ? (
                            res.passed ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            ) : (
                              <XCircle className="h-4 w-4 text-rose-400" />
                            )
                          ) : (
                            <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
                          )}
                          <span className="text-slate-200">{tc.name}</span>
                        </div>
                        {res && !res.passed && (
                          <span className="font-mono text-[11px] text-rose-300">
                            {res.error ||
                              `Expected ${JSON.stringify(res.expected)}, got ${JSON.stringify(res.actual)}`}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        ) : stage === "defense" && defensePlan ? (
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Highlighted Submitted Code */}
            <div className="space-y-3 lg:col-span-6">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">
                  Submitted Code{" "}
                  {activeQuestion && (
                    <span className="ml-2 text-xs font-normal text-sky-400">
                      Highlighting lines {activeQuestion.line_start}–
                      {activeQuestion.line_end}
                    </span>
                  )}
                </h2>
                {hiddenSummary && (
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] text-emerald-300">
                    Hidden {hiddenSummary.passed}/{hiddenSummary.total}
                  </span>
                )}
              </div>
              <CodeEditor
                value={code}
                onChange={() => undefined}
                readOnly
                highlightRange={
                  activeQuestion
                    ? {
                        start: activeQuestion.line_start,
                        end: activeQuestion.line_end,
                      }
                    : null
                }
              />

              {/* Concept Checklist */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white">
                    Concept Mastery Checklist
                  </h3>
                  {trustCard && (
                    <span className="text-xs font-bold text-sky-400">
                      Live Score: {trustCard.total_score}/100
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {conceptChecks.map((c) => {
                    const cls =
                      c.status === "verified"
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                        : c.status === "needs_clarity"
                        ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                        : "border-slate-800 bg-slate-950 text-slate-400";
                    return (
                      <div
                        key={c.concept}
                        className={`rounded-lg border px-2.5 py-2 text-[11px] ${cls}`}
                      >
                        <div className="font-medium">{c.concept}</div>
                        <div className="mt-0.5 capitalize opacity-80">
                          {c.status.replace("_", " ")}
                          {c.score > 0 ? ` · ${c.score}` : ""}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right: Voice Q&A Interviewer */}
            <div className="space-y-4 lg:col-span-6">
              {activeQuestion && !allQuestionsAnswered ? (
                <div className="rounded-2xl border border-violet-500/30 bg-slate-900/80 p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-medium text-violet-300">
                      Question {qIndex + 1} of {defensePlan.questions.length} ·{" "}
                      {activeQuestion.concept}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        const src = await speakQuestion(activeQuestion.question);
                        setVoiceSource(src);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                    >
                      <Volume2 className="h-3.5 w-3.5 text-sky-400" />
                      Replay Voice
                    </button>
                  </div>

                  <p className="text-base font-medium leading-relaxed text-white">
                    &ldquo;{activeQuestion.question}&rdquo;
                  </p>
                  <p className="mt-1.5 text-[10px] text-slate-500">
                    Planner: {defensePlan.source} ({defensePlan.model})
                    {voiceSource ? ` · Voice: ${voiceSource}` : ""}
                  </p>

                  <textarea
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    rows={4}
                    placeholder="Speak using the mic button or type your explanation here..."
                    className="mt-4 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white outline-none focus:border-sky-500"
                  />

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    {sttSupported ? (
                      <button
                        type="button"
                        onClick={toggleMic}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                          listening
                            ? "border-rose-500/50 bg-rose-500/20 text-rose-200"
                            : "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                        }`}
                      >
                        {listening ? (
                          <MicOff className="h-3.5 w-3.5" />
                        ) : (
                          <Mic className="h-3.5 w-3.5 text-sky-400" />
                        )}
                        {listening ? "Stop Mic" : "Speak Answer"}
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-500">
                        Browser speech input unavailable — type your answer
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={handleSubmitAnswer}
                      disabled={evaluating || !answerText.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                    >
                      {evaluating ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      {evaluating ? "Evaluating..." : "Submit Answer"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center">
                  <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-emerald-400" />
                  <h3 className="text-lg font-bold text-white">
                    Concept Defense Complete
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    Your neutral, evidence-based Recruiter Trust Card is ready.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenReport}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Open Recruiter Trust Card
                  </button>
                </div>
              )}

              {/* Answer history */}
              {qaTranscript.length > 0 && (
                <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                  <h3 className="text-xs font-semibold text-slate-300">
                    Reviewed Answers ({qaTranscript.length})
                  </h3>
                  {qaTranscript.map((item, idx) => (
                    <div
                      key={`${item.concept}-${idx}`}
                      className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-200">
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
                          {item.status.replace("_", " ")} · {item.score}
                        </span>
                      </div>
                      <p className="mt-1.5 text-slate-400">{item.feedback}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </main>
  );
}
