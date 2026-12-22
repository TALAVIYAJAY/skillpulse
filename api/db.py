"""Auto-migrating Neon Serverless Postgres layer with seeded example reports."""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv

load_dotenv()

_MEMORY_STORE: Dict[str, Dict[str, Any]] = {}
_MEMORY_USERS: Dict[str, Dict[str, Any]] = {}
_INIT_DONE = False


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _db_url() -> str:
    return os.getenv("DATABASE_URL", "").strip()


def _connect():
    import psycopg2
    import psycopg2.extras

    conn = psycopg2.connect(_db_url(), cursor_factory=psycopg2.extras.RealDictCursor)
    return conn


def _seed_demo_records() -> List[Dict[str, Any]]:
    now = _now_iso()
    strong_code = """function filterAllowedRequests(timestamps, limit, windowMs) {
  const indexed = timestamps.map((ts, idx) => ({ ts, idx }));
  indexed.sort((a, b) => a.ts - b.ts || a.idx - b.idx);

  const accepted = [];
  const allowed = new Array(timestamps.length).fill(false);
  let head = 0;

  for (const item of indexed) {
    while (head < accepted.length && accepted[head] < item.ts - windowMs) {
      head++;
    }
    if (accepted.length - head < limit) {
      accepted.push(item.ts);
      allowed[item.idx] = true;
    }
  }
  return allowed;
}"""

    strong_timeline = [
        {"t": 0, "event": "session_started", "code": "function filterAllowedRequests(timestamps, limit, windowMs) {\n  return [];\n}"},
        {"t": 42, "event": "snapshot", "code": "function filterAllowedRequests(timestamps, limit, windowMs) {\n  const indexed = timestamps.map((ts, idx) => ({ ts, idx }));\n  indexed.sort((a, b) => a.ts - b.ts || a.idx - b.idx);\n  return [];\n}"},
        {"t": 115, "event": "test_failed", "note": "Public 1/3 passed", "code": "function filterAllowedRequests(timestamps, limit, windowMs) {\n  const indexed = timestamps.map((ts, idx) => ({ ts, idx }));\n  indexed.sort((a, b) => a.ts - b.ts || a.idx - b.idx);\n  const accepted = [];\n  let head = 0;\n  return indexed.map(() => true);\n}"},
        {"t": 218, "event": "test_passed", "note": "Public 3/3 · Hidden 3/3", "code": strong_code},
    ]

    followup_code = """function runTtlCache(ops) {
  const store = new Map();
  const out = [];
  for (const op of ops) {
    if (op.type === "set") {
      if (op.ttl <= 0) store.delete(op.key);
      else store.set(op.key, { v: op.value, exp: op.time + op.ttl });
    } else if (op.type === "get") {
      const entry = store.get(op.key);
      out.push(entry && op.time < entry.exp ? entry.v : null);
    }
  }
  return out;
}"""

    followup_timeline = [
        {"t": 0, "event": "session_started", "code": "function runTtlCache(ops) {\n  return [];\n}"},
        {"t": 18, "event": "tab_switch", "note": "Left tab for 14s"},
        {"t": 34, "event": "paste_burst", "note": "Pasted 392 chars in 1 event", "code": followup_code},
        {"t": 49, "event": "off_screen_gaze", "note": "Prolonged off-screen gaze (11.4s)"},
        {"t": 62, "event": "test_passed", "note": "Public 2/2 · Hidden 3/3", "code": followup_code},
    ]

    return [
        {
            "id": "demo-strong-ownership",
            "candidate_label": "Demo Candidate A (Progressive)",
            "problem_id": "rate-limiter",
            "problem_title": "Sliding-Window Rate Limiter",
            "track": "Backend Logic",
            "language": "javascript",
            "code": strong_code,
            "public_passed": 3,
            "public_total": 3,
            "hidden_passed": 3,
            "hidden_total": 3,
            "cues": {
                "tab_switches": 0,
                "large_paste_count": 0,
                "max_paste_chars": 0,
                "offscreen_gaze_sec": 1.2,
                "second_face_events": 0,
                "head_turn_spikes": 1,
                "camera_enabled": True,
                "duration_sec": 248,
            },
            "timeline": strong_timeline,
            "defense_plan": {
                "source": "demo-seed",
                "model": "seed",
                "questions": [
                    {
                        "id": "q1",
                        "concept": "Core Logic",
                        "line_start": 7,
                        "line_end": 16,
                        "question": "Why did you advance a `head` pointer instead of calling `accepted.shift()` inside the loop?",
                    },
                    {
                        "id": "q2",
                        "concept": "Time & Space Complexity",
                        "line_start": 3,
                        "line_end": 12,
                        "question": "What is the overall time complexity and why?",
                    },
                    {
                        "id": "q3",
                        "concept": "Edge Cases",
                        "line_start": 10,
                        "line_end": 12,
                        "question": "Why did you use `<` instead of `<=` when expiring timestamps?",
                    },
                    {
                        "id": "q4",
                        "concept": "Authenticity Check",
                        "line_start": 2,
                        "line_end": 16,
                        "question": "If timestamps arrive strictly sorted in production, how would you simplify memory usage?",
                    },
                ],
            },
            "qa_transcript": [
                {
                    "concept": "Core Logic",
                    "question": "Why did you advance a `head` pointer instead of calling `accepted.shift()` inside the loop?",
                    "answer": "Calling shift() re-indexes the whole array in O(n), which makes the loop O(n^2). Moving head keeps each eviction O(1) amortized.",
                    "status": "verified",
                    "score": 94,
                    "feedback": "Spot-on explanation of amortized O(1) window eviction.",
                },
                {
                    "concept": "Time & Space Complexity",
                    "question": "What is the overall time complexity and why?",
                    "answer": "O(n log n) because of sorting the indexed timestamps; space is O(n) for indexed, accepted, and the output array.",
                    "status": "verified",
                    "score": 92,
                    "feedback": "Correct Big-O accounting for both time and space.",
                },
                {
                    "concept": "Edge Cases",
                    "question": "Why did you use `<` instead of `<=` when expiring timestamps?",
                    "answer": "Because the window is inclusive on both ends: a request at t - windowMs still counts inside the current window.",
                    "status": "verified",
                    "score": 90,
                    "feedback": "Accurately traced the inclusive boundary condition.",
                },
                {
                    "concept": "Authenticity Check",
                    "question": "If timestamps arrive strictly sorted in production, how would you simplify memory usage?",
                    "answer": "Skip sorting and store only the last limit timestamps in a small ring buffer, keeping memory O(limit).",
                    "status": "verified",
                    "score": 93,
                    "feedback": "Strong architectural follow-up demonstrating genuine mastery.",
                },
            ],
            "concept_checks": [
                {"concept": "Core Logic", "status": "verified", "score": 94},
                {"concept": "Time & Space Complexity", "status": "verified", "score": 92},
                {"concept": "Edge Cases", "status": "verified", "score": 90},
                {"concept": "Authenticity Check", "status": "verified", "score": 93},
            ],
            "trust_card": {
                "total_score": 95,
                "level": "Strong Evidence",
                "level_code": "strong",
                "breakdown": {
                    "correctness": 35,
                    "correctness_max": 35,
                    "defense_mastery": 42,
                    "defense_max": 45,
                    "session_signals": 18,
                    "signals_max": 20,
                },
                "reasons": [
                    "Passed all 3 randomized hidden edge-case tests.",
                    "Concept defense: 4/4 verified.",
                    "Solution was typed progressively with zero large paste bursts.",
                    "Zero biometric video stored; only ephemeral attention counts retained.",
                ],
            },
            "is_demo": True,
            "created_at": now,
            "updated_at": now,
        },
        {
            "id": "demo-followup-paste",
            "candidate_label": "Demo Candidate B (Bulk Paste Signal)",
            "problem_id": "ttl-cache-ops",
            "problem_title": "TTL Cache Operation Replay",
            "track": "Backend Logic",
            "language": "javascript",
            "code": followup_code,
            "public_passed": 2,
            "public_total": 2,
            "hidden_passed": 3,
            "hidden_total": 3,
            "cues": {
                "tab_switches": 1,
                "large_paste_count": 1,
                "max_paste_chars": 392,
                "offscreen_gaze_sec": 11.4,
                "second_face_events": 0,
                "head_turn_spikes": 3,
                "camera_enabled": True,
                "duration_sec": 88,
            },
            "timeline": followup_timeline,
            "defense_plan": {
                "source": "demo-seed",
                "model": "seed",
                "questions": [
                    {
                        "id": "q1",
                        "concept": "Core Logic",
                        "line_start": 4,
                        "line_end": 12,
                        "question": "Walk me through lines 4–12: what happens when a key is overwritten before expiry?",
                    },
                    {
                        "id": "q2",
                        "concept": "Time & Space Complexity",
                        "line_start": 2,
                        "line_end": 13,
                        "question": "What happens to memory if millions of keys expire and are never queried again?",
                    },
                    {
                        "id": "q3",
                        "concept": "Edge Cases",
                        "line_start": 6,
                        "line_end": 10,
                        "question": "Why does line 6 delete the key when `op.ttl <= 0`?",
                    },
                    {
                        "id": "q4",
                        "concept": "Authenticity Check",
                        "line_start": 4,
                        "line_end": 12,
                        "question": "I noticed a larger paste block during this attempt. Could you explain lines 8–11 in your own words?",
                    },
                ],
            },
            "qa_transcript": [
                {
                    "concept": "Core Logic",
                    "question": "Walk me through lines 4–12: what happens when a key is overwritten before expiry?",
                    "answer": "It updates the Map with the new value and expiry time.",
                    "status": "needs_clarity",
                    "score": 62,
                    "feedback": "Correct high-level answer, though brief on Map replacement semantics.",
                },
                {
                    "concept": "Time & Space Complexity",
                    "question": "What happens to memory if millions of keys expire and are never queried again?",
                    "answer": "Not sure, Map handles it automatically maybe?",
                    "status": "unverified",
                    "score": 28,
                    "feedback": "Missed lazy eviction leak — JS Map does not auto-expire entries.",
                },
                {
                    "concept": "Edge Cases",
                    "question": "Why does line 6 delete the key when `op.ttl <= 0`?",
                    "answer": "So it doesn't stay in the cache anymore.",
                    "status": "needs_clarity",
                    "score": 58,
                    "feedback": "Partially accurate; did not mention overwriting an older valid value.",
                },
                {
                    "concept": "Authenticity Check",
                    "question": "I noticed a larger paste block during this attempt. Could you explain lines 8–11 in your own words?",
                    "answer": "It checks if entry exists and returns null otherwise.",
                    "status": "needs_clarity",
                    "score": 55,
                    "feedback": "Surface summary; skipped explaining the strict `<` expiry boundary.",
                },
            ],
            "concept_checks": [
                {"concept": "Core Logic", "status": "needs_clarity", "score": 62},
                {"concept": "Time & Space Complexity", "status": "unverified", "score": 28},
                {"concept": "Edge Cases", "status": "needs_clarity", "score": 58},
                {"concept": "Authenticity Check", "status": "needs_clarity", "score": 55},
            ],
            "trust_card": {
                "total_score": 68,
                "level": "Follow-Up Recommended",
                "level_code": "followup",
                "breakdown": {
                    "correctness": 35,
                    "correctness_max": 35,
                    "defense_mastery": 20,
                    "defense_max": 45,
                    "session_signals": 13,
                    "signals_max": 20,
                },
                "reasons": [
                    "Passed all 3 randomized hidden edge-case tests.",
                    "Concept defense: 0/4 verified, 3 partially clarified.",
                    "Observed 1 large paste event(s) (largest: 392 chars) — prompted targeted walkthrough.",
                    "Attention cues recorded 1 tab switch(es) and 11.4s off-screen gaze (no video stored).",
                ],
            },
            "is_demo": True,
            "created_at": now,
            "updated_at": now,
        },
        {
            "id": "demo-fail-integrity",
            "candidate_label": "Template: Integrity Violation",
            "problem_id": "two-sum",
            "problem_title": "Two Sum",
            "track": "Hash Map",
            "language": "python",
            "code": """def two_sum(nums, target):
    seen = {}
    for i, num in enumerate(nums):
        comp = target - num
        if comp in seen:
            return [seen[comp], i]
        seen[num] = i
    return []""",
            "public_passed": 3,
            "public_total": 3,
            "hidden_passed": 3,
            "hidden_total": 3,
            "cues": {
                "tab_switches": 1,
                "large_paste_count": 1,
                "max_paste_chars": 182,
                "offscreen_gaze_sec": 7.5,
                "second_face_events": 1,
                "head_turn_spikes": 2,
                "camera_enabled": True,
                "duration_sec": 41,
                "irregularity_log": [
                    "11:12:04 · Tab switched away",
                    "11:12:19 · Large paste (182 chars)",
                    "11:12:31 · 2+ faces detected in frame",
                ],
            },
            "timeline": [
                {"t": 0, "event": "session_started", "code": "def two_sum(nums, target):\n    # Write your code below\n    "},
                {"t": 12, "event": "tab_switch", "note": "Browser tab lost focus"},
                {"t": 24, "event": "paste_burst", "note": "Pasted 182 chars in 1 event", "code": "def two_sum(nums, target):\n    seen = {}\n    for i, num in enumerate(nums):\n        comp = target - num\n        if comp in seen:\n            return [seen[comp], i]\n        seen[num] = i\n    return []"},
                {"t": 34, "event": "second_face", "note": "Local mesh detected 2+ faces"},
                {"t": 41, "event": "test_passed", "note": "Public 3/3 · Hidden 3/3"},
            ],
            "defense_plan": {"source": "demo-seed", "model": "seed", "questions": []},
            "qa_transcript": [
                {
                    "concept": "Core Logic (MCQ)",
                    "question": "What goes wrong if you insert seen[num] = i BEFORE checking target - num?",
                    "answer": "At index 0 (num = 3), it matches itself and wrongly returns [0, 0]",
                    "status": "verified",
                    "score": 100,
                    "feedback": "Correct!",
                },
            ],
            "concept_checks": [
                {"concept": "Core Logic (MCQ)", "status": "verified", "score": 100},
                {"concept": "Edge Cases & Complexity (Multi-Select)", "status": "verified", "score": 100},
                {"concept": "Code Ownership (Text)", "status": "verified", "score": 90},
            ],
            "trust_card": {
                "verdict": "FAIL",
                "verdict_reason": "Integrity check failed (Second face detected (1x), Tab switch during exam (1x), Large paste detected (1x)). Automatic FAIL even with score 88/100.",
                "min_pass_score": 70,
                "cheating_flagged": True,
                "criteria": [
                    {"name": "Minimum Score (>= 70/100 & hidden tests)", "passed": True, "detail": "Score 88/100 · Hidden 3/3"},
                    {"name": "Integrity & Non-Cheating Check", "passed": False, "detail": "Integrity gate failed: second face detected (1x), tab switch (1x), large paste (1x)."},
                ],
                "total_score": 88,
                "level": "Fail · Integrity Violation",
                "level_code": "review",
                "breakdown": {
                    "correctness": 35,
                    "correctness_max": 35,
                    "defense_mastery": 44,
                    "defense_max": 45,
                    "session_signals": 9,
                    "signals_max": 20,
                },
                "reasons": [
                    "Passed all 3 randomized hidden edge-case tests.",
                    "Concept defense: 3/3 verified.",
                    "Integrity check failed (Second face detected (1x), Tab switch during exam (1x), Large paste detected (1x)). Automatic FAIL even with score 88/100.",
                ],
            },
            "is_demo": True,
            "created_at": now,
            "updated_at": now,
        },
    ]


def ensure_schema() -> None:
    """Create tables and seed demo reports once per runtime."""
    global _INIT_DONE
    if _INIT_DONE:
        return

    if not _db_url():
        for rec in _seed_demo_records():
            _MEMORY_STORE.setdefault(rec["id"], rec)
        _INIT_DONE = True
        return

    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS sp_sessions (
                    id TEXT PRIMARY KEY,
                    candidate_label TEXT NOT NULL DEFAULT 'Anonymous Candidate',
                    problem_id TEXT NOT NULL,
                    problem_title TEXT NOT NULL,
                    track TEXT NOT NULL,
                    language TEXT NOT NULL DEFAULT 'javascript',
                    code TEXT NOT NULL,
                    public_passed INT NOT NULL DEFAULT 0,
                    public_total INT NOT NULL DEFAULT 0,
                    hidden_passed INT NOT NULL DEFAULT 0,
                    hidden_total INT NOT NULL DEFAULT 0,
                    cues JSONB NOT NULL DEFAULT '{}'::jsonb,
                    timeline JSONB NOT NULL DEFAULT '[]'::jsonb,
                    defense_plan JSONB NOT NULL DEFAULT '{}'::jsonb,
                    qa_transcript JSONB NOT NULL DEFAULT '[]'::jsonb,
                    concept_checks JSONB NOT NULL DEFAULT '[]'::jsonb,
                    trust_card JSONB,
                    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                );
                """
            )
            cur.execute(
                """
                ALTER TABLE sp_sessions
                ADD COLUMN IF NOT EXISTS user_email TEXT;
                """
            )
            cur.execute(
                """
                ALTER TABLE sp_sessions
                ADD COLUMN IF NOT EXISTS attempt_number INT NOT NULL DEFAULT 1;
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS sp_users (
                    email TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    password_hash TEXT NOT NULL,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                );
                """
            )
            # Clean up old pre-Two-Sum tests for talaviyajay10@gmail.com as requested.
            cur.execute(
                """
                DELETE FROM sp_sessions
                WHERE LOWER(user_email) = 'talaviyajay10@gmail.com'
                  AND problem_id <> 'two-sum';
                """
            )
            for rec in _seed_demo_records():
                cur.execute(
                    """
                    INSERT INTO sp_sessions (
                        id, candidate_label, problem_id, problem_title, track, language, code,
                        public_passed, public_total, hidden_passed, hidden_total,
                        cues, timeline, defense_plan, qa_transcript, concept_checks, trust_card, is_demo
                    ) VALUES (
                        %s, %s, %s, %s, %s, %s, %s,
                        %s, %s, %s, %s,
                        %s::jsonb, %s::jsonb, %s::jsonb, %s::jsonb, %s::jsonb, %s::jsonb, %s
                    )
                    ON CONFLICT (id) DO NOTHING;
                    """,
                    (
                        rec["id"],
                        rec["candidate_label"],
                        rec["problem_id"],
                        rec["problem_title"],
                        rec["track"],
                        rec["language"],
                        rec["code"],
                        rec["public_passed"],
                        rec["public_total"],
                        rec["hidden_passed"],
                        rec["hidden_total"],
                        json.dumps(rec["cues"]),
                        json.dumps(rec["timeline"]),
                        json.dumps(rec["defense_plan"]),
                        json.dumps(rec["qa_transcript"]),
                        json.dumps(rec["concept_checks"]),
                        json.dumps(rec["trust_card"]),
                        True,
                    ),
                )
        conn.commit()
        _INIT_DONE = True
    finally:
        conn.close()


def _serialize_row(row: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(row)
    for dt_key in ("created_at", "updated_at"):
        val = out.get(dt_key)
        if hasattr(val, "isoformat"):
            out[dt_key] = val.isoformat()
    return out


def save_session(record: Dict[str, Any]) -> Dict[str, Any]:
    ensure_schema()
    if not _db_url():
        _MEMORY_STORE[record["id"]] = record
        return record

    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO sp_sessions (
                    id, candidate_label, user_email, attempt_number,
                    problem_id, problem_title, track, language, code,
                    public_passed, public_total, hidden_passed, hidden_total,
                    cues, timeline, defense_plan, qa_transcript, concept_checks, trust_card, is_demo
                ) VALUES (
                    %s, %s, %s, %s,
                    %s, %s, %s, %s, %s,
                    %s, %s, %s, %s,
                    %s::jsonb, %s::jsonb, %s::jsonb, %s::jsonb, %s::jsonb, %s::jsonb, %s
                )
                ON CONFLICT (id) DO UPDATE SET
                    qa_transcript = EXCLUDED.qa_transcript,
                    concept_checks = EXCLUDED.concept_checks,
                    trust_card = EXCLUDED.trust_card,
                    updated_at = NOW()
                RETURNING *;
                """,
                (
                    record["id"],
                    record.get("candidate_label", "Anonymous Candidate"),
                    record.get("user_email"),
                    int(record.get("attempt_number", 1)),
                    record["problem_id"],
                    record["problem_title"],
                    record["track"],
                    record.get("language", "javascript"),
                    record["code"],
                    record.get("public_passed", 0),
                    record.get("public_total", 0),
                    record.get("hidden_passed", 0),
                    record.get("hidden_total", 0),
                    json.dumps(record.get("cues", {})),
                    json.dumps(record.get("timeline", [])),
                    json.dumps(record.get("defense_plan", {})),
                    json.dumps(record.get("qa_transcript", [])),
                    json.dumps(record.get("concept_checks", [])),
                    json.dumps(record.get("trust_card")) if record.get("trust_card") is not None else None,
                    bool(record.get("is_demo", False)),
                ),
            )
            saved = cur.fetchone()
        conn.commit()
        return _serialize_row(saved)
    finally:
        conn.close()


def get_session(session_id: str) -> Optional[Dict[str, Any]]:
    ensure_schema()
    if not _db_url():
        return _MEMORY_STORE.get(session_id)

    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM sp_sessions WHERE id = %s;", (session_id,))
            row = cur.fetchone()
            return _serialize_row(row) if row else None
    finally:
        conn.close()


def list_sessions(limit: int = 20) -> List[Dict[str, Any]]:
    ensure_schema()
    if not _db_url():
        rows = list(_MEMORY_STORE.values())
        rows.sort(key=lambda r: str(r.get("created_at", "")), reverse=True)
        return rows[:limit]

    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, candidate_label, user_email, attempt_number,
                       problem_id, problem_title, track, language,
                       public_passed, public_total, hidden_passed, hidden_total,
                       trust_card, is_demo, created_at, updated_at
                FROM sp_sessions
                ORDER BY is_demo DESC, created_at DESC
                LIMIT %s;
                """,
                (limit,),
            )
            rows = cur.fetchall()
            return [_serialize_row(r) for r in rows]
    finally:
        conn.close()


def list_user_sessions(email: str, limit: int = 20) -> List[Dict[str, Any]]:
    """Return ONLY non-demo sessions belonging to the authenticated user's email."""
    ensure_schema()
    clean_email = email.strip().lower()
    if not _db_url():
        rows = [
            r
            for r in _MEMORY_STORE.values()
            if not r.get("is_demo") and (r.get("user_email") or "").lower() == clean_email
        ]
        rows.sort(key=lambda r: str(r.get("created_at", "")), reverse=True)
        return rows[:limit]

    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, candidate_label, user_email, attempt_number,
                       problem_id, problem_title, track, language,
                       public_passed, public_total, hidden_passed, hidden_total,
                       trust_card, is_demo, created_at, updated_at
                FROM sp_sessions
                WHERE LOWER(user_email) = %s AND is_demo = FALSE
                ORDER BY created_at DESC
                LIMIT %s;
                """,
                (clean_email, limit),
            )
            rows = cur.fetchall()
            return [_serialize_row(r) for r in rows]
    finally:
        conn.close()


def create_user(email: str, name: str, password_hash: str) -> Dict[str, Any]:
    ensure_schema()
    clean_email = email.strip().lower()
    if not _db_url():
        if clean_email in _MEMORY_USERS:
            raise ValueError("An account with this email already exists.")
        user = {
            "email": clean_email,
            "name": name.strip()[:60],
            "password_hash": password_hash,
            "created_at": _now_iso(),
        }
        _MEMORY_USERS[clean_email] = user
        return {"email": user["email"], "name": user["name"], "created_at": user["created_at"]}

    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT email FROM sp_users WHERE email = %s;", (clean_email,))
            if cur.fetchone():
                raise ValueError("An account with this email already exists.")
            cur.execute(
                """
                INSERT INTO sp_users (email, name, password_hash)
                VALUES (%s, %s, %s)
                RETURNING email, name, created_at;
                """,
                (clean_email, name.strip()[:60], password_hash),
            )
            row = cur.fetchone()
        conn.commit()
        return _serialize_row(row)
    finally:
        conn.close()


def get_user(email: str) -> Optional[Dict[str, Any]]:
    ensure_schema()
    clean_email = email.strip().lower()
    if not _db_url():
        return _MEMORY_USERS.get(clean_email)

    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT email, name, password_hash, created_at FROM sp_users WHERE email = %s;",
                (clean_email,),
            )
            row = cur.fetchone()
            return _serialize_row(row) if row else None
    finally:
        conn.close()


def get_user_history(email: str) -> Dict[str, Any]:
    """Return problem IDs attempted and total attempt count for an email."""
    ensure_schema()
    clean_email = email.strip().lower()
    if not _db_url():
        user_rows = [
            r for r in _MEMORY_STORE.values() if (r.get("user_email") or "").lower() == clean_email
        ]
        return {
            "attempt_count": len(user_rows),
            "attempted_problem_ids": sorted({r["problem_id"] for r in user_rows}),
        }

    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT problem_id FROM sp_sessions WHERE LOWER(user_email) = %s ORDER BY created_at DESC;",
                (clean_email,),
            )
            rows = cur.fetchall()
            pids = [r["problem_id"] for r in rows]
            return {
                "attempt_count": len(pids),
                "attempted_problem_ids": sorted(set(pids)),
            }
    finally:
        conn.close()
