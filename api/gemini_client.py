"""Free-tier, rate-limit-proof Gemini REST client with deterministic fallbacks."""

from __future__ import annotations

import json
import os
import re
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv

load_dotenv()

TEXT_MODELS = [
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-2.0-flash-lite",
]

TTS_MODELS = [
    "gemini-2.5-flash-preview-tts",
]


def _get_api_key() -> str:
    key = os.getenv("GEMINI_API_KEY", "").strip()
    if not key or key == "your_gemini_api_key_here":
        return ""
    return key


def _extract_json(raw: str) -> Optional[Dict[str, Any]]:
    if not raw:
        return None
    cleaned = raw.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        match = re.search(r"\{[\s\S]*\}", cleaned)
        if match:
            try:
                parsed = json.loads(match.group(0))
                return parsed if isinstance(parsed, dict) else None
            except Exception:
                return None
    return None


def _numbered_code(code: str) -> str:
    return "\n".join(f"{i+1:02d}: {line}" for i, line in enumerate(code.splitlines()))


def _fallback_defense_plan(
    problem_title: str,
    code: str,
    cues: Dict[str, Any],
) -> Dict[str, Any]:
    lines = [l for l in code.splitlines() if l.strip()]
    total_lines = max(1, len(code.splitlines()))
    mid_start = max(1, min(total_lines, 2))
    mid_end = min(total_lines, max(mid_start, min(8, total_lines)))

    paste_bursts = int(cues.get("large_paste_count", 0) or 0)
    offscreen = float(cues.get("offscreen_gaze_sec", 0) or 0)
    if paste_bursts > 0:
        auth_q = (
            f"I noticed a larger paste block during '{problem_title}'. "
            f"In your own words, walk me step by step through lines {mid_start}–{mid_end} and why you structured it that way."
        )
    elif offscreen >= 8:
        auth_q = (
            f"Take a quick moment on lines {mid_start}–{mid_end}: what was the trickiest decision you made while writing this, "
            "and what alternative approach did you rule out?"
        )
    else:
        auth_q = (
            f"Walk me through lines {mid_start}–{mid_end} in your own words: if a teammate reviewed this PR, "
            "how would you explain your design choice?"
        )

    return {
        "source": "deterministic-fallback",
        "model": "rule-based",
        "questions": [
            {
                "id": "q1",
                "concept": "Core Logic",
                "line_start": mid_start,
                "line_end": mid_end,
                "question": f"Walk me through the core logic of your `{problem_title}` solution — what state or data structure drives the main loop?",
                "what_to_listen_for": "Mentions the actual data structure, ordering/state updates, and return value.",
            },
            {
                "id": "q2",
                "concept": "Time & Space Complexity",
                "line_start": 1,
                "line_end": min(total_lines, 12),
                "question": "What is the time and space complexity of your implementation, and where is the main bottleneck if input grows 100x?",
                "what_to_listen_for": "Accurate Big-O estimate referencing sorting, loops, or map/set storage.",
            },
            {
                "id": "q3",
                "concept": "Edge Cases",
                "line_start": max(1, total_lines - 6),
                "line_end": total_lines,
                "question": "Name one tricky edge case (like empty input, duplicates, null values, or boundary limits) and explain how your code handles it.",
                "what_to_listen_for": "Identifies a concrete edge case and traces the code branch.",
            },
            {
                "id": "q4",
                "concept": "Authenticity Check",
                "line_start": mid_start,
                "line_end": min(total_lines, mid_end + 3),
                "question": auth_q,
                "what_to_listen_for": "Natural, specific ownership reasoning consistent with the submitted lines.",
            },
        ][: (4 if lines else 3)],
    }


def generate_defense_plan(
    problem: Dict[str, Any],
    code: str,
    public_passed: int,
    public_total: int,
    hidden_passed: int,
    hidden_total: int,
    cues: Dict[str, Any],
) -> Dict[str, Any]:
    """Single Gemini REST call to generate targeted line-linked verification questions."""
    api_key = _get_api_key()
    if not api_key:
        return _fallback_defense_plan(problem["title"], code, cues)

    prompt = f"""You are a friendly, sharp senior software engineer running a short post-coding concept defense.
Your goal is to verify the candidate genuinely understands the exact code they submitted — NOT to be adversarial.

Problem: {problem['title']} ({problem['track']})
Public tests passed: {public_passed}/{public_total}
Hidden tests passed: {hidden_passed}/{hidden_total}
Session numeric cues (neutral triggers, zero biometrics stored):
- Large paste bursts: {cues.get('large_paste_count', 0)} (max {cues.get('max_paste_chars', 0)} chars)
- Tab switches: {cues.get('tab_switches', 0)}
- Off-screen gaze seconds: {cues.get('offscreen_gaze_sec', 0)}
- Second face events: {cues.get('second_face_events', 0)}

Submitted code (numbered lines):
{_numbered_code(code)}

Return ONLY valid JSON with this exact shape:
{{
  "questions": [
    {{
      "id": "q1",
      "concept": "Core Logic",
      "line_start": 1,
      "line_end": 6,
      "question": "Concise spoken-style question referencing specific lines or variable names",
      "what_to_listen_for": "Brief rubric for evaluator"
    }},
    {{
      "id": "q2",
      "concept": "Time & Space Complexity",
      "line_start": 1,
      "line_end": 10,
      "question": "...",
      "what_to_listen_for": "..."
    }},
    {{
      "id": "q3",
      "concept": "Edge Cases",
      "line_start": 1,
      "line_end": 10,
      "question": "...",
      "what_to_listen_for": "..."
    }},
    {{
      "id": "q4",
      "concept": "Authenticity Check",
      "line_start": 1,
      "line_end": 10,
      "question": "If large_paste_count > 0 or offscreen_gaze_sec >= 8 or tab_switches > 0, politely ask them to walk through a specific block in their own words. Otherwise ask a creative 'what if' twist.",
      "what_to_listen_for": "..."
    }}
  ]
}}
Keep each question under 32 words so it sounds natural spoken aloud."""

    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        for model in TEXT_MODELS:
            try:
                resp = client.models.generate_content(model=model, contents=prompt)
                parsed = _extract_json(getattr(resp, "text", "") or "")
                if parsed and isinstance(parsed.get("questions"), list) and len(parsed["questions"]) >= 3:
                    return {
                        "source": "gemini",
                        "model": model,
                        "questions": parsed["questions"][:4],
                    }
            except Exception:
                continue
    except Exception:
        pass

    return _fallback_defense_plan(problem["title"], code, cues)


def _fallback_evaluate_answer(answer: str, concept: str) -> Dict[str, Any]:
    words = [w for w in re.findall(r"[a-zA-Z0-9_]+", answer.lower()) if len(w) >= 3]
    tech_terms = {
        "loop", "sort", "map", "set", "array", "stack", "hash", "cache", "queue",
        "window", "index", "null", "empty", "time", "space", "log", "linear",
        "constant", "edge", "case", "duplicate", "filter", "slice", "clamp",
        "cycle", "dfs", "visited", "quote", "bracket", "expire", "ttl", "deny",
        "admin", "owner", "error", "count", "merge", "overlap", "mutation",
        "o", "n", "nlogn",
    }
    hits = len(set(words) & tech_terms)
    if len(words) >= 14 and hits >= 2:
        return {
            "source": "deterministic-fallback",
            "status": "verified",
            "score": 88,
            "feedback": f"Clear explanation covering concrete details for {concept}.",
            "follow_up": "",
        }
    if len(words) >= 7:
        return {
            "source": "deterministic-fallback",
            "status": "needs_clarity",
            "score": 60,
            "feedback": f"Good direction on {concept}, though a bit brief — mentioning specific lines or complexity makes it stronger.",
            "follow_up": "Can you mention the exact data structure or edge case in your code that handles that?",
        }
    return {
        "source": "deterministic-fallback",
        "status": "unverified",
        "score": 25,
        "feedback": f"Answer was too short to confirm understanding of {concept}.",
        "follow_up": "",
    }


def evaluate_defense_answer(
    problem_title: str,
    code: str,
    question: Dict[str, Any],
    answer: str,
) -> Dict[str, Any]:
    """Evaluate a single spoken/typed defense answer."""
    api_key = _get_api_key()
    concept = str(question.get("concept", "Core Logic"))
    if not api_key or len(answer.strip()) < 3:
        return _fallback_evaluate_answer(answer, concept)

    prompt = f"""Evaluate a candidate's answer to a short code-defense question. Be fair, concise, and evidence-based.

Problem: {problem_title}
Concept: {concept}
Question asked: {question.get('question', '')}
What to listen for: {question.get('what_to_listen_for', '')}
Candidate answer: {answer}

Candidate code (numbered):
{_numbered_code(code)}

Return ONLY valid JSON:
{{
  "status": "verified" | "needs_clarity" | "unverified",
  "score": 0 to 100,
  "feedback": "1 concise, neutral sentence explaining why",
  "follow_up": "Optional 1-sentence follow-up ONLY if status is needs_clarity, else empty string"
}}"""

    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        for model in TEXT_MODELS:
            try:
                resp = client.models.generate_content(model=model, contents=prompt)
                parsed = _extract_json(getattr(resp, "text", "") or "")
                if parsed and parsed.get("status") in ("verified", "needs_clarity", "unverified"):
                    return {
                        "source": "gemini",
                        "model": model,
                        "status": parsed["status"],
                        "score": max(0, min(100, int(parsed.get("score", 60)))),
                        "feedback": str(parsed.get("feedback", "")).strip() or "Answer reviewed.",
                        "follow_up": str(parsed.get("follow_up", "")).strip(),
                    }
            except Exception:
                continue
    except Exception:
        pass

    return _fallback_evaluate_answer(answer, concept)


def synthesize_tts_base64(text: str) -> Dict[str, Any]:
    """Try Gemini TTS REST for natural speech; cleanly signal browser fallback on error/limit."""
    api_key = _get_api_key()
    if not api_key or not text.strip():
        return {"ok": False, "fallback": "browser"}

    try:
        import base64
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        for model in TTS_MODELS:
            try:
                resp = client.models.generate_content(
                    model=model,
                    contents=text[:450],
                    config=types.GenerateContentConfig(
                        response_modalities=["AUDIO"],
                        speech_config=types.SpeechConfig(
                            voice_config=types.VoiceConfig(
                                prebuilt_voice_config=types.PrebuiltVoiceConfig(
                                    voice_name="Kore"
                                )
                            )
                        ),
                    ),
                )
                candidates = getattr(resp, "candidates", None) or []
                for cand in candidates:
                    parts = getattr(getattr(cand, "content", None), "parts", None) or []
                    for part in parts:
                        inline = getattr(part, "inline_data", None)
                        if inline and getattr(inline, "data", None):
                            raw_bytes = inline.data
                            b64 = (
                                raw_bytes
                                if isinstance(raw_bytes, str)
                                else base64.b64encode(raw_bytes).decode("ascii")
                            )
                            return {
                                "ok": True,
                                "model": model,
                                "mime_type": getattr(inline, "mime_type", "audio/wav") or "audio/wav",
                                "audio_base64": b64,
                            }
            except Exception:
                continue
    except Exception:
        pass

    return {"ok": False, "fallback": "browser"}
