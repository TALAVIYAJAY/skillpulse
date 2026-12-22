"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, LogOut, Mail, ShieldCheck } from "lucide-react";
import type { AuthUser } from "@/lib/types";

interface ProfileMenuProps {
  user: AuthUser;
  attemptCount: number;
  onSignOut: () => void;
}

export function ProfileMenu({ user, attemptCount, onSignOut }: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const initial = (user.name || user.email || "U").trim().charAt(0).toUpperCase();

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-950/90 py-1 pl-1.5 pr-2.5 text-xs text-slate-200 transition hover:border-sky-500/50"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sky-500/20 text-[11px] font-bold text-sky-300">
          {initial}
        </span>
        <span className="hidden max-w-[120px] truncate font-medium sm:inline">
          {user.name}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-slate-800 bg-slate-900 p-3 shadow-2xl">
          <div className="border-b border-slate-800 pb-2.5">
            <div className="truncate text-sm font-semibold text-white">
              {user.name}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-400">
              <Mail className="h-3 w-3 shrink-0 text-slate-500" />
              <span className="truncate">{user.email}</span>
            </div>
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-300">
              <ShieldCheck className="h-3 w-3" />
              {attemptCount} completed · Attempt #{attemptCount + 1}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
            className="mt-2 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-500/10"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      )}
    </div>
  );
}
