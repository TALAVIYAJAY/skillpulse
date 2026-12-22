"use client";

import { useRef } from "react";
import { Lock } from "lucide-react";

interface CodeEditorProps {
  value: string;
  onChange: (next: string) => void;
  onLargePaste?: (chars: number) => void;
  highlightRange?: { start: number; end: number } | null;
  lockedHeader?: string;
  lockedFooter?: string;
  readOnly?: boolean;
  minHeight?: number;
}

export function CodeEditor({
  value,
  onChange,
  onLargePaste,
  highlightRange,
  lockedHeader,
  lockedFooter,
  readOnly = false,
  minHeight = 320,
}: CodeEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lines = value.split("\n");

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (readOnly) return;
    if (e.key === "Tab") {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = `${value.slice(0, start)}  ${value.slice(end)}`;
      onChange(updated);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (readOnly || !onLargePaste) return;
    const text = e.clipboardData.getData("text");
    if (text && text.length >= 80) {
      onLargePaste(text.length);
    }
  };

  const isHighlighted = (lineNumber: number) => {
    if (!highlightRange) return false;
    return lineNumber >= highlightRange.start && lineNumber <= highlightRange.end;
  };

  if (readOnly) {
    return (
      <div
        className="overflow-auto rounded-xl border border-slate-800 bg-slate-950 font-mono text-xs leading-6"
        style={{ maxHeight: 460 }}
      >
        <div className="min-w-max py-3">
          {lines.map((line, idx) => {
            const lineNum = idx + 1;
            const active = isHighlighted(lineNum);
            return (
              <div
                key={lineNum}
                className={`flex px-3 transition-colors ${
                  active
                    ? "border-l-2 border-sky-400 bg-sky-500/15"
                    : "border-l-2 border-transparent"
                }`}
              >
                <span className="mr-4 w-7 select-none text-right text-slate-600">
                  {lineNum}
                </span>
                <pre className="m-0 whitespace-pre text-slate-200">{line || " "}</pre>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950 font-mono text-[13px] leading-6 focus-within:border-sky-500/60">
      {lockedHeader && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/90 px-4 py-2 text-xs text-sky-300">
          <pre className="m-0 overflow-x-auto whitespace-pre font-mono">
            {lockedHeader}
          </pre>
          <span className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
            <Lock className="h-2.5 w-2.5" />
            Locked
          </span>
        </div>
      )}

      <div className="relative flex" style={{ minHeight }}>
        <div className="select-none border-r border-slate-800/80 bg-slate-950/90 py-3 pl-2 pr-3 text-right text-xs text-slate-600">
          {lines.map((_, idx) => {
            const lineNum = idx + (lockedHeader ? 2 : 1);
            const active = isHighlighted(lineNum);
            return (
              <div
                key={lineNum}
                className={`h-6 ${active ? "font-semibold text-sky-400" : ""}`}
              >
                {lineNum}
              </div>
            );
          })}
        </div>

        <div className="relative flex-1 overflow-auto">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className="relative z-10 h-full w-full resize-none bg-transparent px-4 py-3 font-mono text-[13px] leading-6 text-slate-100 outline-none"
            style={{ minHeight }}
            placeholder="Write your solution below..."
          />
        </div>
      </div>

      {lockedFooter && (
        <div className="border-t border-slate-800/80 bg-slate-900/90 px-4 py-1.5 text-xs text-sky-300">
          <pre className="m-0 font-mono">{lockedFooter}</pre>
        </div>
      )}
    </div>
  );
}
