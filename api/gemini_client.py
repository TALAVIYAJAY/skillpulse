"""Free-tier Gemini REST client:
- Multi-model fallback for defense planning & reference-solution grading.
- Real WAV-wrapped 24 kHz TTS using the selected 'Kore' studio voice.
- Multimodal STT (audio/webm or audio/wav -> accurate technical transcript).
- Deterministic fallbacks so rate limits never break the app.
"""

from __future__ import annotations

import base64
import io
import json
import os
import re
import wave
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

SELECTED_TTS_VOICE = "Kore"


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


def _pcm_to_wav_base64(raw_pcm: bytes, sample_rate: int = 24000) -> str:
    """Wrap raw 16-bit mono PCM bytes from Gemini TTS in a standard 44-byte WAV header."""
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(sample_rate)
        wav_file.writeframes(raw_pcm)
    return base64.b64encode(buf.getvalue()).decode("ascii")


def _fallback_defense_plan(
    problem_title: str,
    code: str,
    cues: Dict[str, Any],
) -> Dict[str, Any]:
    total_lines = max(1, len(code.splitlines()))
    mid_start = max(1, min(total_lines, 2))
    mid_end = min(total_lines, max(mid_start, min(8, total_lines)))

    paste_bursts = int(cues.get("large_paste_count", 0) or 0)
    offscreen = float(cues.get("offscreen_gaze_sec", 0) or 0)
    if paste_bursts > 0:
        auth_q = (
            f"I noticed a larger paste block during '{problem_title}'. "
            f"Walk me step by step through lines {mid_start}–{mid_end} in your own words."
        )
    elif offscreen >= 8:
        auth_q = (
            f"On lines {mid_start}–{mid_end}, what was the trickiest decision you made "
            "and what alternative did you rule out?"
        )
    else:
        auth_q = (
            f"Walk me through lines {mid_start}–{mid_end}: how would you explain your "
            "design choice in a pull request review?"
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
                "question": f"Walk me through the core logic of your `{problem_title}` solution — what data structure drives the main loop?",
                "what_to_listen_for": "Matches the actual algorithm and explains state updates accurately.",
            },
            {
                "id": "q2",
                "concept": "Time & Space Complexity",
                "line_start": 1,
                "line_end": min(total_lines, 12),
                "question": "What is the time and space complexity of your implementation if the input grows 100x?",
                "what_to_listen_for": "Accurate Big-O analysis referencing sorting, loops, or storage.",
            },
            {
                "id": "q3",
                "concept": "Edge Cases",
                "line_start": max(1, total_lines - 6),
                "line_end": total_lines,
                "question": "Name one tricky edge case (empty input, duplicates, or boundary limits) and explain how your code handles it.",
                "what_to_listen_for": "Identifies a concrete edge case and traces the exact branch.",
            },
            {
                "id": "q4",
                "concept": "Authenticity Check",
                "line_start": mid_start,
                "line_end": min(total_lines, mid_end + 3),
                "question": auth_q,
                "what_to_listen_for": "Clear ownership reasoning consistent with the submitted lines.",
            },
        ],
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
    """Single Gemini REST call comparing candidate code against the real reference solution."""
    api_key = _get_api_key()
    if not api_key:
        return _fallback_defense_plan(problem["title"], code, cues)

    reference_solution = problem.get("reference_solution", "")
    irregularities = cues.get("irregularity_log") or []
    irreg_text = "\n".join(f"- {entry}" for entry in irregularities[:10]) if irregularities else "None recorded"

    prompt = f"""You are a sharp, fair senior engineer running a brief post-coding concept defense.
Verify the candidate truly understands both the problem AND the exact code they submitted.

Problem: {problem['title']} ({problem['track']})
Public tests passed: {public_passed}/{public_total}
Hidden tests passed: {hidden_passed}/{hidden_total}
Live irregularity events (local browser only, zero video stored):
{irreg_text}
Numeric summary: pastes={cues.get('large_paste_count', 0)}, tab_switches={cues.get('tab_switches', 0)}, offscreen_sec={cues.get('offscreen_gaze_sec', 0)}, second_face={cues.get('second_face_events', 0)}

Reference solution (for your grading context — NEVER reveal it to the candidate!):
{reference_solution}

Candidate submitted code (numbered lines):
{_numbered_code(code)}

Return ONLY valid JSON with this exact shape:
{{
  "questions": [
    {{
      "id": "q1",
      "concept": "Core Logic",
      "line_start": 1,
      "line_end": 6,
      "question": "Short spoken question referencing their code (or asking how they would solve it if code is empty/broken).",
      "what_to_listen_for": "Specific detail from the problem & reference solution"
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
      "question": "If any paste/tab/gaze/second_face irregularity occurred, politely ask them to explain that specific moment/block in their own words. Otherwise ask a concise 'what if' edge twist.",
      "what_to_listen_for": "..."
    }}
  ]
}}
Keep every question under 30 words so it sounds natural spoken aloud."""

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
        "loop", "sort", "map", "set", "dict", "array", "list", "queue", "pointer",
        "window", "index", "null", "none", "empty", "time", "space", "log", "linear",
        "constant", "edge", "case", "duplicate", "clamp", "expire", "ttl", "page",
        "slice", "overwrite", "boundary", "inclusive", "head", "ceil", "floor",
    }
    hits = len(set(words) & tech_terms)
    if len(words) >= 12 and hits >= 2:
        return {
            "source": "deterministic-fallback",
            "status": "verified",
            "score": 88,
            "feedback": f"Clear explanation covering concrete technical details for {concept}.",
            "follow_up": "",
        }
    if len(words) >= 8 and hits >= 1:
        return {
            "source": "deterministic-fallback",
            "status": "needs_clarity",
            "score": 55,
            "feedback": f"Partially addresses {concept}, but needs more specific reasoning or edge-case detail.",
            "follow_up": "",
        }
    return {
        "source": "deterministic-fallback",
        "status": "unverified",
        "score": 0,
        "feedback": f"Answer did not demonstrate sufficient understanding of {concept}.",
        "follow_up": "",
    }


def evaluate_defense_answer(
    problem_title: str,
    code: str,
    question: Dict[str, Any],
    answer: str,
    reference_solution: str = "",
) -> Dict[str, Any]:
    """Evaluate a spoken/typed defense answer strictly against the problem & reference solution."""
    api_key = _get_api_key()
    concept = str(question.get("concept", "Core Logic"))
    if not api_key or len(answer.strip()) < 3:
        return _fallback_evaluate_answer(answer, concept)

    prompt = f"""You are grading a candidate's answer to a technical code-defense question.
Be STRICT about correctness: wrong, vague, joke, or irrelevant answers MUST be marked "unverified" with score 0–25.

Problem: {problem_title}
Concept: {concept}
Question asked: {question.get('question', '')}
What to listen for: {question.get('what_to_listen_for', '')}
Candidate answer: {answer}

Reference solution (ground truth):
{reference_solution or 'N/A'}

Candidate code (numbered):
{_numbered_code(code)}

Return ONLY valid JSON:
{{
  "status": "verified" | "needs_clarity" | "unverified",
  "score": 0 to 100,
  "feedback": "1 concise, neutral sentence explaining correctness",
  "follow_up": ""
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
                        "score": max(0, min(100, int(parsed.get("score", 0)))),
                        "feedback": str(parsed.get("feedback", "")).strip() or "Answer reviewed.",
                        "follow_up": str(parsed.get("follow_up", "")).strip(),
                    }
            except Exception:
                continue
    except Exception:
        pass

    return _fallback_evaluate_answer(answer, concept)


def transcribe_audio_base64(audio_base64: str, mime_type: str = "audio/webm") -> Dict[str, Any]:
    """Transcribe candidate mic audio accurately using Gemini Flash multimodal REST."""
    api_key = _get_api_key()
    if not api_key or not audio_base64:
        return {"ok": False, "error": "Gemini API key or audio missing."}

    try:
        from google import genai
        from google.genai import types

        raw_bytes = base64.b64decode(audio_base64)
        client = genai.Client(api_key=api_key)
        clean_mime = (mime_type or "audio/webm").split(";", 1)[0].strip()

        for model in TEXT_MODELS:
            try:
                resp = client.models.generate_content(
                    model=model,
                    contents=[
                        types.Part.from_bytes(data=raw_bytes, mime_type=clean_mime),
                        "Transcribe this spoken software engineering answer verbatim into plain text. Preserve technical terms like O(n log n), Map, dict, slice, pointer, TTL, null, None, etc. Return ONLY the transcript text.",
                    ],
                )
                text = (getattr(resp, "text", "") or "").strip()
                if text:
                    return {"ok": True, "model": model, "transcript": text}
            except Exception:
                continue
    except Exception as exc:
        return {"ok": False, "error": str(exc)}

    return {"ok": False, "error": "Transcription unavailable right now."}


def assess_integrity(
    problem_title: str,
    code: str,
    cues: Dict[str, Any],
    qa_transcript: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Ask Gemini Flash to review camera irregularity logs + cues + defense answers for cheating risk."""
    tab_switches = int(cues.get("tab_switches", 0) or 0)
    paste_bursts = int(cues.get("large_paste_count", 0) or 0)
    offscreen_sec = float(cues.get("offscreen_gaze_sec", 0) or 0)
    second_face = int(cues.get("second_face_events", 0) or 0)
    irreg_log = cues.get("irregularity_log") or []

    # Deterministic hard fallback first (also protects against free-tier quota limits).
    hard_flags: List[str] = []
    if second_face >= 1:
        hard_flags.append(f"second face detected in frame ({second_face}x)")
    if paste_bursts >= 2:
        hard_flags.append(f"repeated large pastes ({paste_bursts}x)")
    if tab_switches >= 3:
        hard_flags.append(f"multiple tab switches ({tab_switches}x)")
    if offscreen_sec >= 20.0:
        hard_flags.append(f"prolonged off-screen gaze ({offscreen_sec:.1f}s)")

    if hard_flags:
        return {
            "source": "rule+ai",
            "cheating_detected": True,
            "risk": "high",
            "summary": "Integrity gate failed: " + ", ".join(hard_flags) + ".",
        }

    api_key = _get_api_key()
    if not api_key:
        risk = "moderate" if (paste_bursts == 1 or tab_switches >= 1 or offscreen_sec >= 8) else "low"
        return {
            "source": "deterministic-fallback",
            "cheating_detected": False,
            "risk": risk,
            "summary": (
                "No severe integrity violations detected in local camera logs."
                if risk == "low"
                else "Minor attention/paste cues noted; no conclusive cheating pattern."
            ),
        }

    qa_summary = "\n".join(
        f"- {q.get('concept')}: status={q.get('status')}, score={q.get('score')}, answer={str(q.get('answer',''))[:140]}"
        for q in (qa_transcript or [])
    ) or "No answers yet."

    irreg_text = "\n".join(f"- {e}" for e in irreg_log[:12]) if irreg_log else "None recorded."

    prompt = f"""You are an assessment integrity reviewer.
Analyze these local camera irregularity logs (zero video stored), numeric behavior cues, and defense answers for signs of cheating (e.g., copying from another screen/AI or having off-screen help).

Problem: {problem_title}
Numeric cues:
- Large paste bursts: {paste_bursts} (max {cues.get('max_paste_chars', 0)} chars)
- Tab switches: {tab_switches}
- Off-screen gaze seconds: {offscreen_sec:.1f}s
- Head turn spikes: {cues.get('head_turn_spikes', 0)}
- Second face events: {second_face}

Local Camera Irregularity Log:
{irreg_text}

Candidate Defense Answers:
{qa_summary}

Submitted Code Length: {len(code or '')} chars

Return ONLY valid JSON:
{{
  "risk": "low" | "moderate" | "high",
  "cheating_detected": true | false,
  "summary": "1 concise, factual sentence explaining the integrity finding"
}}
Only set cheating_detected=true if risk is "high" (clear strong pattern of external assistance or copying despite poor understanding)."""

    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        for model in TEXT_MODELS:
            try:
                resp = client.models.generate_content(model=model, contents=prompt)
                parsed = _extract_json(getattr(resp, "text", "") or "")
                if parsed and parsed.get("risk") in ("low", "moderate", "high"):
                    high = parsed["risk"] == "high" or bool(parsed.get("cheating_detected", False))
                    return {
                        "source": "gemini",
                        "model": model,
                        "cheating_detected": high,
                        "risk": "high" if high else parsed["risk"],
                        "summary": str(parsed.get("summary", "")).strip() or "Integrity log reviewed by AI.",
                    }
            except Exception:
                continue
    except Exception:
        pass

    return {
        "source": "deterministic-fallback",
        "cheating_detected": False,
        "risk": "low",
        "summary": "No severe integrity violations detected in local camera logs.",
    }


def synthesize_tts_base64(text: str) -> Dict[str, Any]:
    """Generate natural studio-quality speech using Gemini TTS ('Kore') wrapped as playable WAV."""
    api_key = _get_api_key()
    if not api_key or not text.strip():
        return {"ok": False, "fallback": "browser"}

    try:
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
                                    voice_name=SELECTED_TTS_VOICE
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
                            raw_data = inline.data
                            raw_bytes = (
                                base64.b64decode(raw_data)
                                if isinstance(raw_data, str)
                                else bytes(raw_data)
                            )
                            mime = str(getattr(inline, "mime_type", "") or "").lower()
                            if "l16" in mime or "pcm" in mime or not raw_bytes.startswith(b"RIFF"):
                                b64_wav = _pcm_to_wav_base64(raw_bytes, sample_rate=24000)
                                out_mime = "audio/wav"
                            else:
                                b64_wav = base64.b64encode(raw_bytes).decode("ascii")
                                out_mime = mime or "audio/wav"
                            return {
                                "ok": True,
                                "model": model,
                                "voice": SELECTED_TTS_VOICE,
                                "mime_type": out_mime,
                                "audio_base64": b64_wav,
                            }
            except Exception:
                continue
    except Exception:
        pass

    return {"ok": False, "fallback": "browser"}
