"use client";

import { useMemo, useState } from "react";
import { Clock, Code2, AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import type { TimelineEvent } from "@/lib/types";
import { CodeEditor } from "./CodeEditor";

interface CodeReplayProps {
  timeline: TimelineEvent[];
  finalCode: string;
}

const EVENT_META: Record<
  TimelineEvent["event"],
  { label: string; badge: string }
> = {
  session_started: {
    label: "Started",
    badge: "border-slate-700 bg-slate-800 text-slate-300",
  },
  snapshot: {
    label: "Edit Snapshot",
    badge: "border-sky-500/30 bg-sky-500/10 text-sky-300",
  },
  paste_burst: {
    label: "Large Paste",
    badge: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  tab_switch: {
    label: "Tab Switch",
    badge: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  },
  off_screen_gaze: {
    label: "Off-Screen Gaze",
    badge: "border-violet-500/30 bg-violet-500/10 text-violet-300",
  },
  second_face: {
    label: "2+ Faces",
    badge: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  },
  test_failed: {
    label: "Tests Failed",
    badge: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  },
  test_passed: {
    label: "Tests Passed",
    badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  },
};

export function CodeReplay({ timeline, finalCode }: CodeReplayProps) {
  const safeEvents = useMemo<TimelineEvent[]>(() => {
    if (timeline && timeline.length > 0) return timeline;
    return [{ t: 0, event: "session_started", code: finalCode }];
  }, [timeline, finalCode]);

  const [index, setIndex] = useState<number>(safeEvents.length - 1);
  const current = safeEvents[Math.min(index, safeEvents.length - 1)];

  // Resolve the latest code snapshot at or before the current timeline event.
  const displayedCode = useMemo(() => {
    for (let i = index; i >= 0; i--) {
      if (safeEvents[i]?.code) return safeEvents[i].code as string;
    }
    return finalCode;
  }, [index, safeEvents, finalCode]);

  const meta = EVENT_META[current.event] || EVENT_META.snapshot;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Code2 className="h-4 w-4 text-sky-400" />
          Lightweight Code Replay Timeline
        </div>
        <span className="text-[11px] text-slate-400">
          Zero video recorded · {safeEvents.length} events (~{Math.max(1, Math.round(JSON.stringify(safeEvents).length / 1024))} KB)
        </span>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.badge}`}>
              {current.event === "test_passed" && <CheckCircle2 className="h-3 w-3" />}
              {current.event === "test_failed" && <XCircle className="h-3 w-3" />}
              {(current.event === "paste_burst" || current.event === "second_face") && (
                <AlertTriangle className="h-3 w-3" />
              )}
              {meta.label}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              <Clock className="h-3 w-3" />
              +{current.t}s
            </span>
          </div>
          {current.note && <span className="text-xs text-slate-300">{current.note}</span>}
        </div>

        <input
          type="range"
          min={0}
          max={Math.max(0, safeEvents.length - 1)}
          value={index}
          onChange={(e) => setIndex(Number(e.target.value))}
          className="w-full accent-sky-400"
        />

        <div className="mt-2 flex flex-wrap gap-1.5">
          {safeEvents.map((ev, idx) => {
            const m = EVENT_META[ev.event] || EVENT_META.snapshot;
            const active = idx === index;
            return (
              <button
                key={`${ev.t}-${idx}`}
                type="button"
                onClick={() => setIndex(idx)}
                className={`rounded-md border px-2 py-0.5 text-[10px] transition ${
                  active
                    ? "border-sky-400 bg-sky-500/20 text-sky-200"
                    : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-600"
                }`}
              >
                +{ev.t}s {m.label}
              </button>
            );
          })}
        </div>
      </div>

      <CodeEditor value={displayedCode} onChange={() => undefined} readOnly />
    </div>
  );
}
