"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Eye, ShieldCheck, Users } from "lucide-react";

interface FaceMeshMetrics {
  offscreenSecDelta: number;
  secondFace: boolean;
  headTurnSpike: boolean;
  direction?: "LEFT" | "RIGHT" | "UP" | "DOWN" | "MISSING";
  yawDelta?: number;
  pitchDelta?: number;
}

interface FaceMeshPanelProps {
  enabled: boolean;
  compulsory?: boolean;
  onToggle: (next: boolean) => void;
  onReadyChange?: (ready: boolean) => void;
  onMetrics: (delta: FaceMeshMetrics) => void;
  offscreenSec: number;
  secondFaceEvents: number;
  headTurnSpikes: number;
  irregularityLog?: string[];
}

interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
}

interface Connection {
  start: number;
  end: number;
}

interface FaceLandmarkerStatic {
  FACE_LANDMARKS_TESSELATION?: Connection[];
  FACE_LANDMARKS_FACE_OVAL?: Connection[];
  FACE_LANDMARKS_LEFT_EYE?: Connection[];
  FACE_LANDMARKS_RIGHT_EYE?: Connection[];
  FACE_LANDMARKS_LEFT_IRIS?: Connection[];
  FACE_LANDMARKS_RIGHT_IRIS?: Connection[];
  FACE_LANDMARKS_LIPS?: Connection[];
}

interface FaceLandmarkerLike {
  detectForVideo: (
    video: HTMLVideoElement,
    timestampMs: number
  ) => { faceLandmarks?: NormalizedLandmark[][] };
  close?: () => void;
}

function drawConnections(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedLandmark[],
  connections: Connection[] | undefined,
  w: number,
  h: number,
  color: string,
  lineWidth: number
) {
  if (!connections || connections.length === 0) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  for (const c of connections) {
    const a = landmarks[c.start];
    const b = landmarks[c.end];
    if (!a || !b) continue;
    ctx.moveTo(a.x * w, a.y * h);
    ctx.lineTo(b.x * w, b.y * h);
  }
  ctx.stroke();
}

export function FaceMeshPanel({
  enabled,
  compulsory = false,
  onToggle,
  onReadyChange,
  onMetrics,
  offscreenSec,
  secondFaceEvents,
  headTurnSpikes,
  irregularityLog = [],
}: FaceMeshPanelProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onMetricsRef = useRef(onMetrics);
  onMetricsRef.current = onMetrics;
  const onReadyRef = useRef(onReadyChange);
  onReadyRef.current = onReadyChange;

  const [status, setStatus] = useState<string>(
    compulsory ? "Camera required to start" : "Camera off"
  );
  const [liveFaces, setLiveFaces] = useState<number>(0);
  const [yawDeg, setYawDeg] = useState<number>(0);
  const [pitchDeg, setPitchDeg] = useState<number>(0);
  const [blinks, setBlinks] = useState<number>(0);

  useEffect(() => {
    if (!enabled) {
      setStatus(compulsory ? "Camera required to begin" : "Camera paused");
      setLiveFaces(0);
      onReadyRef.current?.(false);
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let landmarker: FaceLandmarkerLike | null = null;
    let staticMesh: FaceLandmarkerStatic | null = null;
    let lastVideoTime = -1;
    let lastMetricMs = performance.now();
    let lastTurnMs = 0;
    let lastSecondFaceMs = 0;
    let wasBlinking = false;
    // Auto-calibrate resting neutral (yaw, pitch) from first ~6 frames
    const calibYaw: number[] = [];
    const calibPitch: number[] = [];
    let baseYaw: number | null = null;
    let basePitch: number | null = null;
    // Require sustained >= 0.8s away before logging a directional head-turn event
    let awayStartMs: number | null = null;
    let awayLoggedForHold = false;
    // Remember last active turn direction so extreme turns past frontal lock still log RIGHT/LEFT/UP/DOWN
    let lastTurnDir: "LEFT" | "RIGHT" | "UP" | "DOWN" | null = null;
    let lastTurnYaw = 0;
    let lastTurnPitch = 0;
    let lastTurnSeenMs = 0;

    async function start() {
      setStatus("Requesting webcam access...");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: "user" },
          audio: false,
        });
      } catch {
        if (!cancelled) {
          setStatus("Camera permission denied");
          onReadyRef.current?.(false);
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
      onReadyRef.current?.(true);

      setStatus("Loading 478-point face mesh (local WASM)...");
      try {
        const vision = await import("@mediapipe/tasks-vision");
        staticMesh = vision.FaceLandmarker as unknown as FaceLandmarkerStatic;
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

        if (!cancelled) setStatus("478-pt live mesh active · 0 frames uploaded");
      } catch {
        if (!cancelled) {
          setStatus("Webcam live (mesh model unavailable offline)");
        }
      }

      const loop = (nowMs: number) => {
        if (cancelled) return;
        const vid = videoRef.current;
        const canvas = canvasRef.current;

        if (vid && canvas && vid.readyState >= 2) {
          if (canvas.width !== vid.videoWidth || canvas.height !== vid.videoHeight) {
            canvas.width = vid.videoWidth || 640;
            canvas.height = vid.videoHeight || 480;
          }

          if (landmarker && vid.currentTime !== lastVideoTime) {
            lastVideoTime = vid.currentTime;
            const ctx = canvas.getContext("2d");
            if (ctx) {
              const w = canvas.width;
              const h = canvas.height;
              ctx.clearRect(0, 0, w, h);

              try {
                const res = landmarker.detectForVideo(vid, nowMs);
                const faces = res.faceLandmarks || [];
                setLiveFaces(faces.length);

                faces.forEach((landmarks, fIdx) => {
                  const isPrimary = fIdx === 0;
                  // 1. Connected wireframe tessellation (full face mesh)
                  drawConnections(
                    ctx,
                    landmarks,
                    staticMesh?.FACE_LANDMARKS_TESSELATION,
                    w,
                    h,
                    isPrimary
                      ? "rgba(56, 189, 248, 0.24)"
                      : "rgba(245, 158, 11, 0.3)",
                    0.75
                  );
                  // 2. Key anatomical contours (jaw, eyes, lips, irises)
                  const accent = isPrimary ? "#38bdf8" : "#f59e0b";
                  drawConnections(
                    ctx,
                    landmarks,
                    staticMesh?.FACE_LANDMARKS_FACE_OVAL,
                    w,
                    h,
                    accent,
                    1.4
                  );
                  drawConnections(
                    ctx,
                    landmarks,
                    staticMesh?.FACE_LANDMARKS_LEFT_EYE,
                    w,
                    h,
                    "#34d399",
                    1.4
                  );
                  drawConnections(
                    ctx,
                    landmarks,
                    staticMesh?.FACE_LANDMARKS_RIGHT_EYE,
                    w,
                    h,
                    "#34d399",
                    1.4
                  );
                  drawConnections(
                    ctx,
                    landmarks,
                    staticMesh?.FACE_LANDMARKS_LIPS,
                    w,
                    h,
                    "#a78bfa",
                    1.2
                  );
                  drawConnections(
                    ctx,
                    landmarks,
                    staticMesh?.FACE_LANDMARKS_LEFT_IRIS,
                    w,
                    h,
                    "#fde047",
                    1.5
                  );
                  drawConnections(
                    ctx,
                    landmarks,
                    staticMesh?.FACE_LANDMARKS_RIGHT_IRIS,
                    w,
                    h,
                    "#fde047",
                    1.5
                  );

                  // 3. Draw ALL 478 landmark dots moving smoothly with the face
                  ctx.fillStyle = isPrimary
                    ? "rgba(186, 230, 253, 0.85)"
                    : "rgba(253, 230, 138, 0.9)";
                  for (let i = 0; i < landmarks.length; i++) {
                    const pt = landmarks[i];
                    ctx.beginPath();
                    ctx.arc(pt.x * w, pt.y * h, i >= 468 ? 2.2 : 1.15, 0, Math.PI * 2);
                    ctx.fill();
                  }
                });

                // Compute live Yaw/Pitch/Blink & integrity deltas at ~6 Hz
                if (nowMs - lastMetricMs >= 160) {
                  const dtSec = Math.min(0.5, Math.max(0, (nowMs - lastMetricMs) / 1000));
                  lastMetricMs = nowMs;

                  let offscreenSecDelta = 0;
                  let headTurnSpike = false;
                  let secondFace = false;
                  let direction: FaceMeshMetrics["direction"] = undefined;
                  let yawDelta = 0;
                  let pitchDelta = 0;

                  if (faces.length === 0) {
                    offscreenSecDelta = dtSec;
                    // If a face just rotated out of frontal range after turning, attribute to that direction!
                    const recentTurn =
                      lastTurnDir !== null && nowMs - lastTurnSeenMs < 4000;
                    if (recentTurn && lastTurnDir) {
                      direction = lastTurnDir;
                      yawDelta = lastTurnYaw;
                      pitchDelta = lastTurnPitch;
                    } else {
                      direction = "MISSING";
                    }
                    if (awayStartMs === null) {
                      awayStartMs = nowMs;
                      awayLoggedForHold = false;
                    } else if (!awayLoggedForHold && nowMs - awayStartMs >= 800) {
                      headTurnSpike = true;
                      awayLoggedForHold = true;
                      lastTurnMs = nowMs;
                    }
                  } else {
                    const lm = faces[0];
                    const nose = lm[1];
                    const leftCheek = lm[234];
                    const rightCheek = lm[454];
                    const forehead = lm[10];
                    const chin = lm[152];

                    if (nose && leftCheek && rightCheek && forehead && chin) {
                      const faceW = Math.max(0.05, rightCheek.x - leftCheek.x);
                      const faceH = Math.max(0.05, chin.y - forehead.y);
                      const rawYaw = ((nose.x - leftCheek.x) / faceW - 0.5) * 90;
                      const rawPitch = ((nose.y - forehead.y) / faceH - 0.5) * 90;

                      if (baseYaw === null || basePitch === null) {
                        calibYaw.push(rawYaw);
                        calibPitch.push(rawPitch);
                        if (calibYaw.length >= 6) {
                          baseYaw =
                            calibYaw.reduce((a, b) => a + b, 0) / calibYaw.length;
                          basePitch =
                            calibPitch.reduce((a, b) => a + b, 0) / calibPitch.length;
                        }
                      } else {
                        // Video is mirrored (-scale-x-100), so negate yaw to match user's real left/right
                        yawDelta = -Math.round(rawYaw - baseYaw);
                        pitchDelta = Math.round(rawPitch - basePitch);
                        setYawDeg(yawDelta);
                        setPitchDeg(pitchDelta);

                        const absY = Math.abs(yawDelta);
                        const absP = Math.abs(pitchDelta);
                        // Lock direction early (10°/9°) so extreme turns always log accurate direction
                        if (absY > 10 || absP > 9) {
                          offscreenSecDelta = dtSec;
                          if (absP >= absY && absP > 9) {
                            direction = pitchDelta > 0 ? "DOWN" : "UP";
                          } else {
                            direction = yawDelta > 0 ? "RIGHT" : "LEFT";
                          }
                          lastTurnDir = direction;
                          lastTurnYaw = yawDelta;
                          lastTurnPitch = pitchDelta;
                          lastTurnSeenMs = nowMs;

                          if (awayStartMs === null) {
                            awayStartMs = nowMs;
                            awayLoggedForHold = false;
                          } else if (!awayLoggedForHold && nowMs - awayStartMs >= 800) {
                            headTurnSpike = true;
                            awayLoggedForHold = true;
                            lastTurnMs = nowMs;
                          }
                        } else {
                          // Looking back straight at monitor — reset timers & cached direction
                          awayStartMs = null;
                          awayLoggedForHold = false;
                          lastTurnDir = null;
                        }
                      }
                    }

                    // Simple eye-blink ratio using left eye vertical opening vs width
                    const topLid = lm[159];
                    const botLid = lm[145];
                    const eyeL = lm[33];
                    const eyeR = lm[133];
                    if (topLid && botLid && eyeL && eyeR) {
                      const ear =
                        Math.abs(botLid.y - topLid.y) /
                        Math.max(0.01, Math.abs(eyeR.x - eyeL.x));
                      if (ear < 0.14 && !wasBlinking) {
                        wasBlinking = true;
                        setBlinks((b) => b + 1);
                      } else if (ear >= 0.19) {
                        wasBlinking = false;
                      }
                    }
                  }

                  if (faces.length > 1 && nowMs - lastSecondFaceMs > 4000) {
                    secondFace = true;
                    lastSecondFaceMs = nowMs;
                  }

                  if (offscreenSecDelta > 0 || headTurnSpike || secondFace) {
                    onMetricsRef.current({
                      offscreenSecDelta,
                      headTurnSpike,
                      secondFace,
                      direction,
                      yawDelta,
                      pitchDelta,
                    });
                  }
                }
              } catch {
                // Ignore transient detection error on a single frame.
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
  }, [enabled, compulsory, onToggle]);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          478-Pt Face Mesh
        </div>
        {!compulsory && (
          <button
            type="button"
            onClick={() => onToggle(!enabled)}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
              enabled
                ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border border-slate-700 bg-slate-800 text-slate-300"
            }`}
          >
            {enabled ? <Camera className="h-3 w-3" /> : <CameraOff className="h-3 w-3" />}
            {enabled ? "On" : "Enable"}
          </button>
        )}
      </div>

      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
        <video
          ref={videoRef}
          muted
          playsInline
          className={`h-full w-full -scale-x-100 object-cover ${
            enabled ? "opacity-90" : "hidden"
          }`}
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
              {compulsory
                ? "Enable webcam to begin live assessment."
                : "Zero video leaves your browser."}
            </p>
          </div>
        )}
        {enabled && (
          <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1 text-[10px]">
            <span className="rounded bg-slate-950/80 px-1.5 py-0.5 text-sky-300">
              Yaw {yawDeg}° · Pitch {pitchDeg}°
            </span>
            <span className="rounded bg-slate-950/80 px-1.5 py-0.5 text-emerald-300">
              Blinks {blinks} · Faces {liveFaces}
            </span>
          </div>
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

      {/* Live Local Irregularity Log (0 AI calls while coding) */}
      <div className="mt-2 rounded-lg border border-slate-800/80 bg-slate-950/80 p-2">
        <div className="mb-1 flex items-center justify-between text-[10px] font-semibold text-slate-300">
          <span>Live Irregularity Log</span>
          <span className="text-slate-500">0 AI calls</span>
        </div>
        {irregularityLog.length === 0 ? (
          <p className="text-[10px] text-slate-500">No irregularities flagged yet.</p>
        ) : (
          <ul className="max-h-24 space-y-1 overflow-y-auto text-[10px] text-amber-300">
            {irregularityLog.slice(-5).map((entry, idx) => (
              <li key={idx} className="truncate font-mono">
                {entry}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
