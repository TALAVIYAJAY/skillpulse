"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  LogOut,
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
import { runTestsByLanguage } from "@/lib/test-runner";
import { hasSpeechRecognition, speakQuestion, stopSpeaking } from "@/lib/voice";
import type {
  AttentionCues,
  AuthUser,
  ConceptCheck,
  DefensePlan,
  ProblemPayload,
  QAEntry,
  SupportedLanguage,
  TestResult,
  TimelineEvent,
  TrustCard,
  UserHistory,
} from "@/lib/types";

const TOKEN_KEY = "skillpulse_auth_token_v1";
const EXAM_LIMIT_SEC = 120; // 2-minute fast coding challenge

export default function AssessPage() {
  const router = useRouter();

  // Auth state (compulsory Email + Password)
  const [authChecking, setAuthChecking] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "signup">("signup");
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [history, setHistory] = useState<UserHistory>({
    attempt_count: 0,
    attempted_problem_ids: [],
  });
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  // Stage flow: "auth" -> "camera_gate" -> "coding" -> "defense"
  const [stage, setStage] = useState<"auth" | "camera_gate" | "coding" | "defense">("auth");
  const [loadingProblem, setLoadingProblem] = useState(false);
  const [problem, setProblem] = useState<ProblemPayload | null>(null);
  const [language, setLanguage] = useState<SupportedLanguage>("javascript");
  const [code, setCode] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);

  // Tests
  const [runningTests, setRunningTests] = useState(false);
  const [publicResults, setPublicResults] = useState<TestResult[] | null>(null);
  const [hiddenSummary, setHiddenSummary] = useState<{
    passed: number;
    total: number;
  } | null>(null);

  // Compulsory live webcam + 478-pt face mesh cues
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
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
  const timelineRef = useRef<TimelineEvent[]>([]);
  const lastSnapshotCodeRef = useRef<string>("");
  const startMsRef = useRef<number>(Date.now());
  const gazeLoggedRef = useRef<boolean>(false);
  const autoSubmittedRef = useRef<boolean>(false);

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
  const [transcribing, setTranscribing] = useState(false);
  const [sttSupported, setSttSupported] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const pushEvent = useCallback((ev: Omit<TimelineEvent, "t">) => {
    const t = Math.max(0, Math.round((Date.now() - startMsRef.current) / 1000));
    timelineRef.current = [...timelineRef.current.slice(-29), { t, ...ev }];
  }, []);

  const pushIrregularity = useCallback((msg: string) => {
    const stamp = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    const line = `${stamp} · ${msg}`;
    setIrregularityLog((prev) => [...prev.slice(-14), line]);
  }, []);

  const getStarterForLang = useCallback(
    (prob: ProblemPayload, lang: SupportedLanguage) =>
      prob.editable_starters?.[lang] ||
      prob.starter_codes?.[lang] ||
      prob.starter_code,
    []
  );

  const assembleFullCode = useCallback(
    (prob: ProblemPayload, lang: SupportedLanguage, bodyCode: string) => {
      const header = prob.locked_headers?.[lang] || "";
      const footer = prob.locked_footers?.[lang] || "";
      if (!header) return bodyCode;
      return `${header}\n${bodyCode}${footer ? `\n${footer}` : ""}`;
    },
    []
  );

  const getFnNameForLang = useCallback(
    (prob: ProblemPayload, lang: SupportedLanguage) =>
      lang === "python"
        ? prob.python_function_name || prob.function_name
        : prob.function_name,
    []
  );

  // Check existing token on mount
  useEffect(() => {
    const hasRecorder =
      typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
    setSttSupported(hasRecorder || hasSpeechRecognition());
    const savedToken = localStorage.getItem(TOKEN_KEY);
    if (!savedToken) {
      setAuthChecking(false);
      setStage("auth");
      return;
    }
    fetch("/api/py/auth/me", {
      headers: { Authorization: `Bearer ${savedToken}` },
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Expired");
        return res.json();
      })
      .then((data) => {
        setToken(savedToken);
        setUser(data.user as AuthUser);
        setHistory(data.history as UserHistory);
        setStage("camera_gate");
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        setStage("auth");
      })
      .finally(() => setAuthChecking(false));

    return () => {
      stopSpeaking();
      try {
        recognitionRef.current?.stop?.();
      } catch {
        // ignore
      }
    };
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setErrorMsg(null);
    try {
      const endpoint =
        authMode === "signup" ? "/api/py/auth/signup" : "/api/py/auth/login";
      const body =
        authMode === "signup"
          ? { name: authName, email: authEmail, password: authPassword }
          : { email: authEmail, password: authPassword };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Auth failed (HTTP ${res.status})`);
      localStorage.setItem(TOKEN_KEY, data.token);
      setToken(data.token);
      setUser(data.user);
      setHistory(data.history);
      setAuthPassword("");
      setStage("camera_gate");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication error.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = () => {
    stopSpeaking();
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setCameraEnabled(false);
    setCameraReady(false);
    setProblem(null);
    setStage("auth");
    setErrorMsg(null);
  };

  const fetchRandomProblem = useCallback(
    async (overrideToken?: string, lang?: SupportedLanguage) => {
      const activeToken = overrideToken || token;
      const activeLang = lang || language;
      setLoadingProblem(true);
      setErrorMsg(null);
      setPublicResults(null);
      setHiddenSummary(null);
      stopSpeaking();
      try {
        const res = await fetch("/api/py/problems/random", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
          },
          body: JSON.stringify({ exclude_ids: history.attempted_problem_ids }),
        });
        if (!res.ok) throw new Error(`Failed to load challenge (HTTP ${res.status})`);
        const data = (await res.json()) as ProblemPayload;
        const starter = getStarterForLang(data, activeLang);
        setProblem(data);
        setCode(starter);
        lastSnapshotCodeRef.current = starter;
        startMsRef.current = Date.now();
        gazeLoggedRef.current = false;
        autoSubmittedRef.current = false;
        setElapsedSec(0);
        setCues({
          tab_switches: 0,
          large_paste_count: 0,
          max_paste_chars: 0,
          offscreen_gaze_sec: 0,
          second_face_events: 0,
          head_turn_spikes: 0,
          camera_enabled: true,
          duration_sec: 0,
          irregularity_log: [],
        });
        setIrregularityLog([]);
        timelineRef.current = [
          { t: 0, event: "session_started", code: assembleFullCode(data, activeLang, starter) },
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
    },
    [token, language, history.attempted_problem_ids, getStarterForLang]
  );

  const handleEnableCameraAndStart = async () => {
    setErrorMsg(null);
    setCameraEnabled(true);
    // Briefly request permission directly so user sees the browser prompt immediately.
    try {
      const probe = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      probe.getTracks().forEach((t) => t.stop());
      setCameraReady(true);
      await fetchRandomProblem();
    } catch {
      setCameraEnabled(false);
      setCameraReady(false);
      setErrorMsg(
        "Webcam access is required to start the live assessment. Allow camera permission and try again."
      );
    }
  };

  const handleLanguageChange = (nextLang: SupportedLanguage) => {
    if (nextLang === language || !problem) return;
    setLanguage(nextLang);
    setPublicResults(null);
    setHiddenSummary(null);
    const starter = getStarterForLang(problem, nextLang);
    setCode(starter);
    lastSnapshotCodeRef.current = starter;
    pushEvent({ event: "snapshot", note: `Switched language to ${nextLang}`, code: starter });
  };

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
      if (sec >= EXAM_LIMIT_SEC && !autoSubmittedRef.current && !submitting) {
        autoSubmittedRef.current = true;
        pushIrregularity("2:00 timer ended — auto-submitted");
        void handleSubmitAndStartDefense();
      }
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, loadingProblem, code, pushEvent, submitting, pushIrregularity]);

  // Tab switch listener during Stage 1.
  useEffect(() => {
    if (stage !== "coding") return;
    const onVisibility = () => {
      if (document.hidden) {
        setCues((prev) => ({ ...prev, tab_switches: prev.tab_switches + 1 }));
        pushEvent({ event: "tab_switch", note: "Browser tab lost focus" });
        pushIrregularity("Tab switched away");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [stage, pushEvent, pushIrregularity]);

  const handleFaceMetrics = useCallback(
    (delta: {
      offscreenSecDelta: number;
      secondFace: boolean;
      headTurnSpike: boolean;
      direction?: "LEFT" | "RIGHT" | "UP" | "DOWN" | "MISSING";
      yawDelta?: number;
      pitchDelta?: number;
    }) => {
      if (stage !== "coding") return;
      setCues((prev) => {
        const nextOff = prev.offscreen_gaze_sec + delta.offscreenSecDelta;
        if (!gazeLoggedRef.current && nextOff >= 6) {
          gazeLoggedRef.current = true;
          pushEvent({
            event: "off_screen_gaze",
            note: `Prolonged off-screen gaze (${nextOff.toFixed(1)}s)`,
          });
          pushIrregularity(`Prolonged off-screen gaze (${nextOff.toFixed(1)}s)`);
        }
        if (delta.headTurnSpike) {
          const dir = delta.direction || "AWAY";
          const note =
            dir === "MISSING"
              ? "Face left camera frame"
              : dir === "DOWN"
              ? `Looked DOWN (pitch ${delta.pitchDelta ?? 0}°)`
              : dir === "UP"
              ? `Looked UP (pitch ${delta.pitchDelta ?? 0}°)`
              : `Looked ${dir} (yaw ${delta.yawDelta ?? 0}°)`;
          pushIrregularity(note);
        }
        if (delta.secondFace) {
          pushEvent({
            event: "second_face",
            note: "Local mesh detected 2+ faces",
          });
          pushIrregularity("2+ faces detected in frame");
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
    [stage, pushEvent, pushIrregularity]
  );

  const handleLargePaste = useCallback(
    (chars: number) => {
      setCues((prev) => ({
        ...prev,
        large_paste_count: prev.large_paste_count + 1,
        max_paste_chars: Math.max(prev.max_paste_chars, chars),
      }));
      pushIrregularity(`Large paste (${chars} chars)`);
      setTimeout(() => {
        pushEvent({
          event: "paste_burst",
          note: `Pasted ${chars} chars in 1 event`,
          code: problem ? assembleFullCode(problem, language, code) : code,
        });
      }, 60);
    },
    [pushEvent, pushIrregularity, problem, language, code, assembleFullCode]
  );

  const handleRunPublicTests = async () => {
    if (!problem) return;
    setRunningTests(true);
    setErrorMsg(null);
    const fullCode = assembleFullCode(problem, language, code);
    const fnName = getFnNameForLang(problem, language);
    const results = await runTestsByLanguage(
      language,
      fullCode,
      fnName,
      problem.public_tests
    );
    setPublicResults(results);
    const passed = results.filter((r) => r.passed).length;
    pushEvent({
      event: passed === results.length ? "test_passed" : "test_failed",
      note: `[${language}] Public ${passed}/${results.length} passed`,
      code: fullCode,
    });
    setRunningTests(false);
  };

  const handleSubmitAndStartDefense = async () => {
    if (!problem || !token) return;
    if (!cameraReady) {
      setErrorMsg("Camera must remain enabled during the assessment.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const fullCode = assembleFullCode(problem, language, code);
      const fnName = getFnNameForLang(problem, language);
      const pubRes = await runTestsByLanguage(
        language,
        fullCode,
        fnName,
        problem.public_tests
      );
      const hidRes = await runTestsByLanguage(
        language,
        fullCode,
        fnName,
        problem.hidden_tests
      );
      setPublicResults(pubRes);
      const pubPassed = pubRes.filter((r) => r.passed).length;
      const hidPassed = hidRes.filter((r) => r.passed).length;
      setHiddenSummary({ passed: hidPassed, total: hidRes.length });

      pushEvent({
        event: hidPassed === hidRes.length ? "test_passed" : "test_failed",
        note: `[${language}] Public ${pubPassed}/${pubRes.length} · Hidden ${hidPassed}/${hidRes.length}`,
        code: fullCode,
      });

      const finalCues: AttentionCues = {
        ...cues,
        camera_enabled: true,
        duration_sec: Math.max(
          1,
          Math.round((Date.now() - startMsRef.current) / 1000)
        ),
        irregularity_log: irregularityLog,
      };

      const res = await fetch("/api/py/sessions/submit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          candidate_label: user?.name || "Candidate",
          problem_id: problem.id,
          language,
          code: fullCode,
          public_passed: pubPassed,
          public_total: pubRes.length,
          hidden_passed: hidPassed,
          hidden_total: hidRes.length,
          cues: finalCues,
          timeline: timelineRef.current,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Submit failed (HTTP ${res.status})`);

      setHistory((prev) => ({
        attempt_count: prev.attempt_count + 1,
        attempted_problem_ids: prev.attempted_problem_ids.includes(problem.id)
          ? prev.attempted_problem_ids
          : [...prev.attempted_problem_ids, problem.id],
      }));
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

  const toggleMic = async () => {
    // Stop active recording and transcribe via Gemini Flash STT (/api/py/stt).
    if (listening && mediaRecorderRef.current) {
      setListening(false);
      mediaRecorderRef.current.stop();
      return;
    }

    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    stopSpeaking();
    setErrorMsg(null);

    if (typeof MediaRecorder !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunksRef.current = [];
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };

        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(audioChunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });
          if (blob.size < 400) return;
          setTranscribing(true);
          try {
            const arrayBuf = await blob.arrayBuffer();
            const bytes = new Uint8Array(arrayBuf);
            let binary = "";
            for (let i = 0; i < bytes.length; i++) {
              binary += String.fromCharCode(bytes[i]);
            }
            const audio_base64 = btoa(binary);
            const res = await fetch("/api/py/stt", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                audio_base64,
                mime_type: blob.type || "audio/webm",
              }),
            });
            const data = await res.json();
            if (data?.ok && data?.transcript) {
              setAnswerText((prev) =>
                prev.trim() ? `${prev.trim()} ${data.transcript}` : data.transcript
              );
            } else {
              setErrorMsg(data?.error || "Could not transcribe audio — you can also type.");
            }
          } catch {
            setErrorMsg("Audio transcription failed — please type your answer.");
          } finally {
            setTranscribing(false);
          }
        };

        recorder.start();
        setListening(true);
        return;
      } catch {
        // Fallback to browser SpeechRecognition if MediaRecorder fails.
      }
    }

    const w = window as unknown as Record<string, any>;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) return;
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

  if (authChecking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#090d16] text-sm text-slate-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-sky-400" />
        Checking session...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#090d16] px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-7xl">
        {/* Top Header */}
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
            {user && (
              <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-[11px] text-slate-300">
                {user.name} · Attempt #{history.attempt_count + 1}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {stage === "coding" && (
              <>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-xs font-semibold ${
                    EXAM_LIMIT_SEC - elapsedSec <= 15
                      ? "bg-rose-500/20 text-rose-300"
                      : EXAM_LIMIT_SEC - elapsedSec <= 40
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-slate-950 text-slate-200"
                  }`}
                >
                  <Clock className="h-3.5 w-3.5 text-sky-400" />
                  {fmtTime(Math.max(0, EXAM_LIMIT_SEC - elapsedSec))}
                </span>
                <button
                  type="button"
                  onClick={() => fetchRandomProblem()}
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
            {user && (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-400 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            )}
          </div>
        </header>

        {errorMsg && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* STAGE 0: Compulsory Email + Password Auth */}
        {stage === "auth" && (
          <div className="mx-auto mt-10 max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-2xl">
            <div className="mb-5 text-center">
              <div className="mx-auto mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-400">
                <Lock className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-bold text-white">
                {authMode === "signup"
                  ? "Create Candidate Account"
                  : "Sign In to Start Assessment"}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Tracks your attempted challenges so every session gives a fresh
                unseen test.
              </p>
            </div>

            <div className="mb-4 grid grid-cols-2 rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signup");
                  setErrorMsg(null);
                }}
                className={`rounded-md py-1.5 transition ${
                  authMode === "signup"
                    ? "bg-sky-500 text-slate-950"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Sign Up
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setErrorMsg(null);
                }}
                className={`rounded-md py-1.5 transition ${
                  authMode === "login"
                    ? "bg-sky-500 text-slate-950"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Sign In
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              {authMode === "signup" && (
                <div>
                  <label className="mb-1 block text-xs text-slate-400">
                    Full Name
                  </label>
                  <input
                    required
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    placeholder="Alex Chen"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Email Address
                </label>
                <input
                  required
                  type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Password (min 6 chars)
                </label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                />
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                {authMode === "signup" ? "Create Account & Continue" : "Sign In"}
              </button>
            </form>

            <p className="mt-4 text-center text-[11px] text-slate-500">
              Just exploring without signing up?{" "}
              <Link
                href="/report/demo-strong-ownership"
                className="text-sky-400 hover:underline"
              >
                View Sample Trust Card
              </Link>
            </p>
          </div>
        )}

        {/* STAGE 0.5: Compulsory Webcam Gate */}
        {stage === "camera_gate" && (
          <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-slate-800 bg-slate-900/80 p-8 text-center shadow-2xl">
            <div className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <Camera className="h-7 w-7" />
            </div>
            <h2 className="text-2xl font-bold text-white">
              Camera Required to Begin
            </h2>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-400">
              SkillPulse runs a <strong className="text-slate-200">478-point MediaPipe Face Mesh</strong>{" "}
              100% locally in your browser during the coding challenge to measure
              attention cues (gaze, head turns, multiple faces).{" "}
              <strong className="text-emerald-300">
                Zero video frames, images, or biometrics ever leave your device.
              </strong>
            </p>

            <div className="mt-5 flex justify-center gap-2 text-xs">
              {(["javascript", "typescript", "python"] as SupportedLanguage[]).map(
                (lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className={`rounded-lg border px-3 py-1.5 font-medium capitalize transition ${
                      language === lang
                        ? "border-sky-400 bg-sky-500/20 text-sky-200"
                        : "border-slate-700 bg-slate-950 text-slate-400 hover:text-white"
                    }`}
                  >
                    {lang === "python" ? "Python 3" : lang}
                  </button>
                )
              )}
            </div>

            <button
              type="button"
              onClick={handleEnableCameraAndStart}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Camera className="h-4 w-4" />
              Enable Camera &amp; Start Challenge
            </button>

            <p className="mt-4 text-[11px] text-slate-500">
              No webcam available?{" "}
              <Link
                href="/report/demo-strong-ownership"
                className="text-sky-400 hover:underline"
              >
                Inspect a completed demo report
              </Link>
            </p>
          </div>
        )}

        {/* STAGE 1: Coding Studio */}
        {stage === "coding" && (loadingProblem || !problem) && (
          <div className="flex h-64 items-center justify-center gap-2 text-sm text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
            Loading your unseen random challenge...
          </div>
        )}

        {stage === "coding" && !loadingProblem && problem && (
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left column */}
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
              </div>

              <FaceMeshPanel
                enabled={cameraEnabled}
                compulsory
                onToggle={setCameraEnabled}
                onReadyChange={setCameraReady}
                onMetrics={handleFaceMetrics}
                offscreenSec={cues.offscreen_gaze_sec}
                secondFaceEvents={cues.second_face_events}
                headTurnSpikes={cues.head_turn_spikes}
                irregularityLog={irregularityLog}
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

            {/* Right column */}
            <div className="space-y-4 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2">
                <div className="flex items-center gap-1.5">
                  {(["javascript", "typescript", "python"] as SupportedLanguage[]).map(
                    (lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => handleLanguageChange(lang)}
                        className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition ${
                          language === lang
                            ? "bg-sky-500 text-slate-950"
                            : "bg-slate-800/80 text-slate-300 hover:bg-slate-700"
                        }`}
                      >
                        {lang === "python" ? "Python 3" : lang}
                      </button>
                    )
                  )}
                </div>
                <span className="text-[10px] text-slate-500">
                  {language === "python"
                    ? "Runs locally via Pyodide WASM (first run downloads ~10MB)"
                    : "Runs locally in isolated Web Worker (instant)"}
                </span>
              </div>

              <CodeEditor
                value={code}
                onChange={setCode}
                onLargePaste={handleLargePaste}
                lockedHeader={problem.locked_headers?.[language]}
                lockedFooter={problem.locked_footers?.[language]}
                minHeight={340}
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] text-slate-500">
                  0 AI calls used while coding · Camera stays local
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
                    {runningTests ? "Running..." : "Run Public Tests"}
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
        )}

        {/* STAGE 2: Voice Concept Defense */}
        {stage === "defense" && defensePlan && (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-6">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">
                  Submitted Code ({language}){" "}
                  {activeQuestion && (
                    <span className="ml-2 text-xs font-normal text-sky-400">
                      Lines {activeQuestion.line_start}–{activeQuestion.line_end}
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
                value={
                  problem
                    ? assembleFullCode(problem, language, code)
                    : code
                }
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
                        {listening ? "Stop & Transcribe" : transcribing ? "Transcribing..." : "Speak Answer"}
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
        )}
      </div>
    </main>
  );
}
