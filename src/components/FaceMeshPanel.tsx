"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Eye, ShieldCheck, Users } from "lucide-react";

interface FaceMeshMetrics {
  offscreenSecDelta: number;
  secondFace: boolean;
  headTurnSpike: boolean;
}

interface FaceMeshPanelProps {
  enabled: boolean;
  onToggle: (next: boolean) => void;
  onMetrics: (delta: FaceMeshMetrics) => void;
  offscreenSec: number;
  secondFaceEvents: number;
  headTurnSpikes: number;
}

interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
}

interface FaceLandmarkerLike {
  detectForVideo: (
    video: HTMLVideoElement,
    timestampMs: number
  ) => { faceLandmarks?: NormalizedLandmark[][] };
  close?: () => void;
}

// Sparse key landmark indices (eyes, brows, nose bridge, jaw, mouth) for crisp visual dots.
const DOT_INDICES = [
  1, 4, 10, 33, 61, 70, 105, 133, 152, 159, 173, 199, 234, 263, 291, 300, 334,
  362, 386, 398, 454, 13, 14, 78, 308, 468, 473,
];

export function FaceMeshPanel({
  enabled,
  onToggle,
  onMetrics,
  offscreenSec,
  secondFaceEvents,
  headTurnSpikes,
}: FaceMeshPanelProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onMetricsRef = useRef(onMetrics);
  onMetricsRef.current = onMetrics;

  const [status, setStatus] = useState<string>("Camera off (optional)");
  const [liveFaces, setLiveFaces] = useState<number>(0);

  useEffect(() => {
    if (!enabled) {
      setStatus("Camera off (demo-safe mode)");
      setLiveFaces(0);
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let landmarker: FaceLandmarkerLike | null = null;
    let lastSampleMs = performance.now();
    let lastTurnMs = 0;
    let lastSecondFaceMs = 0;

    async function start() {
      setStatus("Starting local webcam...");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 320, height: 240, facingMode: "user" },
          audio: false,
        });
      } catch {
        if (!cancelled) {
          setStatus("Camera blocked — continuing without video");
          onToggle(false);
        }
        return;
      }

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play().catch(() => undefined);

      // Load MediaPipe Tasks Vision strictly in-browser (zero video leaves device).
      setStatus("Loading local face-mesh WASM...");
      try {
        const vision = await import("@mediapipe/tasks-vision");
        const fileset = await vision.FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
        );
        landmarker = (await vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numFaces: 2,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: false,
        })) as unknown as FaceLandmarkerLike;

        if (!cancelled) setStatus("Local mesh active · 0 frames uploaded");
      } catch {
        if (!cancelled) {
          setStatus("Webcam active (mesh model unavailable offline)");
        }
      }

      const loop = (nowMs: number) => {
        if (cancelled) return;
        const vid = videoRef.current;
        const canvas = canvasRef.current;

        if (vid && canvas && vid.readyState >= 2) {
          if (canvas.width !== vid.videoWidth || canvas.height !== vid.videoHeight) {
            canvas.width = vid.videoWidth || 320;
            canvas.height = vid.videoHeight || 240;
          }
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            if (landmarker) {
              const dtSec = Math.min(0.5, Math.max(0, (nowMs - lastSampleMs) / 1000));
              if (nowMs - lastSampleMs >= 160) {
                lastSampleMs = nowMs;
                try {
                  const res = landmarker.detectForVideo(vid, nowMs);
                  const faces = res.faceLandmarks || [];
                  setLiveFaces(faces.length);

                  // Draw lightweight dots for every detected face.
                  faces.forEach((landmarks, fIdx) => {
                    ctx.fillStyle = fIdx === 0 ? "#38bdf8" : "#f59e0b";
                    for (const idx of DOT_INDICES) {
                      const pt = landmarks[idx];
                      if (!pt) continue;
                      ctx.beginPath();
                      ctx.arc(
                        pt.x * canvas.width,
                        pt.y * canvas.height,
                        fIdx === 0 ? 2.2 : 2.6,
                        0,
                        Math.PI * 2
                      );
                      ctx.fill();
                    }
                  });

                  let offscreenSecDelta = 0;
                  let headTurnSpike = false;
                  let secondFace = false;

                  if (faces.length === 0) {
                    offscreenSecDelta = dtSec;
                  } else {
                    const lm = faces[0];
                    const nose = lm[1];
                    const leftCheek = lm[234];
                    const rightCheek = lm[454];
                    if (nose && leftCheek && rightCheek) {
                      const width = Math.max(0.05, rightCheek.x - leftCheek.x);
                      const yawOffset = Math.abs((nose.x - leftCheek.x) / width - 0.5);
                      if (yawOffset > 0.24) {
                        offscreenSecDelta = dtSec;
                        if (nowMs - lastTurnMs > 2500) {
                          headTurnSpike = true;
                          lastTurnMs = nowMs;
                        }
                      }
                    }
                  }

                  if (faces.length > 1 && nowMs - lastSecondFaceMs > 4000) {
                    secondFace = true;
                    lastSecondFaceMs = nowMs;
                  }

                  if (offscreenSecDelta > 0 || headTurnSpike || secondFace) {
                    onMetricsRef.current({ offscreenSecDelta, headTurnSpike, secondFace });
                  }
                } catch {
                  // Ignore transient detection frame errors.
                }
              }
            }
          }
        }

        rafId = requestAnimationFrame(loop);
      };

      rafId = requestAnimationFrame(loop);
    }

    start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      try {
        landmarker?.close?.();
      } catch {
        // ignore
      }
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [enabled, onToggle]);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          Local Attention Mesh
        </div>
        <button
          type="button"
          onClick={() => onToggle(!enabled)}
          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
            enabled
              ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
              : "border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
          }`}
        >
          {enabled ? <Camera className="h-3 w-3" /> : <CameraOff className="h-3 w-3" />}
          {enabled ? "On" : "Enable"}
        </button>
      </div>

      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
        <video
          ref={videoRef}
          muted
          playsInline
          className={`h-full w-full -scale-x-100 object-cover ${enabled ? "opacity-90" : "hidden"}`}
        />
        <canvas
          ref={canvasRef}
          className={`pointer-events-none absolute inset-0 h-full w-full -scale-x-100 ${
            enabled ? "" : "hidden"
          }`}
        />
        {!enabled && (
          <div className="flex h-full flex-col items-center justify-center px-3 text-center">
            <CameraOff className="mb-2 h-6 w-6 text-slate-600" />
            <p className="text-[11px] text-slate-400">
              Optional local-only webcam dots. Zero video leaves your browser.
            </p>
          </div>
        )}
        {enabled && (
          <span className="absolute bottom-1.5 left-1.5 rounded bg-slate-950/80 px-1.5 py-0.5 text-[10px] text-sky-300">
            Faces: {liveFaces}
          </span>
        )}
      </div>

      <p className="mt-2 truncate text-[10px] text-slate-500">{status}</p>

      <div className="mt-2 grid grid-cols-3 gap-1.5 text-center text-[10px]">
        <div className="rounded-md bg-slate-950/80 p-1.5">
          <div className="flex items-center justify-center gap-1 text-slate-400">
            <Eye className="h-3 w-3" /> Gaze
          </div>
          <div className="mt-0.5 font-semibold text-slate-200">
            {offscreenSec.toFixed(1)}s
          </div>
        </div>
        <div className="rounded-md bg-slate-950/80 p-1.5">
          <div className="text-slate-400">Turns</div>
          <div className="mt-0.5 font-semibold text-slate-200">{headTurnSpikes}</div>
        </div>
        <div className="rounded-md bg-slate-950/80 p-1.5">
          <div className="flex items-center justify-center gap-1 text-slate-400">
            <Users className="h-3 w-3" /> 2+
          </div>
          <div
            className={`mt-0.5 font-semibold ${
              secondFaceEvents > 0 ? "text-amber-300" : "text-slate-200"
            }`}
          >
            {secondFaceEvents}
          </div>
        </div>
      </div>
    </div>
  );
}
