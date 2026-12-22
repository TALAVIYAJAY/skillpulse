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


def _build_text_question(
    problem: Dict[str, Any],
    code: str,
    cues: Dict[str, Any],
) -> Dict[str, Any]:
    """Generate the single 60-second targeted text question (Gemini + deterministic fallback)."""
    total_lines = max(1, len(code.splitlines()))
    mid_start = max(1, min(total_lines, 2))
    mid_end = min(total_lines, max(mid_start, min(8, total_lines)))
    paste_bursts = int(cues.get("large_paste_count", 0) or 0)
    offscreen = float(cues.get("offscreen_gaze_sec", 0) or 0)

    if paste_bursts > 0:
        fallback_q = (
            f"We noticed a large paste event during '{problem['title']}'. "
            f"In your own words, explain how lines {mid_start}–{mid_end} work and their time complexity."
        )
    elif offscreen >= 6:
        fallback_q = (
            f"In your own words, trace how your '{problem['title']}' solution handles edge cases "
            f"and explain why you chose this approach on lines {mid_start}–{mid_end}."
        )
    else:
        fallback_q = (
            f"Explain your '{problem['title']}' approach in 2–3 sentences: what data structure you used, "
            "its time/space complexity, and one edge case."
        )

    fallback = {
        "source": "deterministic-fallback",
        "model": "rule-based",
        "question": {
            "id": "q3",
            "type": "text",
            "concept": "Code Ownership (Text)",
            "time_limit_sec": 60,
            "line_start": mid_start,
            "line_end": mid_end,
            "question": fallback_q,
            "what_to_listen_for": "Accurate trace matching the actual problem, data structure, and Big-O complexity.",
        },
    }

    api_key = _get_api_key()
    if not api_key:
        return fallback

    irreg = cues.get("irregularity_log") or []
    irreg_text = "\n".join(f"- {e}" for e in irreg[:8]) if irreg else "None recorded"
    prompt = f"""Write ONE concise technical defense question (under 32 words) for a 60-second typed answer.
Problem: {problem['title']}
Irregularity cues:
{irreg_text}
Reference solution:
{problem.get('reference_solution', '')}
Candidate code:
{_numbered_code(code)}

Return ONLY valid JSON:
{{"line_start": 1, "line_end": 6, "question": "...", "what_to_listen_for": "..."}}"""

    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        for model in TEXT_MODELS:
            try:
                resp = client.models.generate_content(model=model, contents=prompt)
                parsed = _extract_json(getattr(resp, "text", "") or "")
                if parsed and parsed.get("question"):
                    return {
                        "source": "gemini",
                        "model": model,
                        "question": {
                            "id": "q3",
                            "type": "text",
                            "concept": "Code Ownership (Text)",
                            "time_limit_sec": 60,
                            "line_start": max(1, int(parsed.get("line_start", mid_start))),
                            "line_end": min(total_lines, max(1, int(parsed.get("line_end", mid_end)))),
                            "question": str(parsed["question"]).strip(),
                            "what_to_listen_for": str(parsed.get("what_to_listen_for", "")).strip(),
                        },
                    }
            except Exception:
                continue
    except Exception:
        pass
    return fallback


def generate_defense_plan(
    problem: Dict[str, Any],
    code: str,
    public_passed: int,
    public_total: int,
    hidden_passed: int,
    hidden_total: int,
    cues: Dict[str, Any],
) -> Dict[str, Any]:
    """Build exact 2-minute Concept Defense:
    - Q1 (30s): Single-Choice MCQ (deterministic grading)
    - Q2 (30s): Multi-Select MCQ (deterministic grading)
    - Q3 (60s): Short Text Defense (Gemini + reference solution grading)
    """
    mcqs = problem.get("defense_mcqs") or []
    q3_bundle = _build_text_question(problem, code, cues)
    questions = [dict(q) for q in mcqs] + [q3_bundle["question"]]
    return {
        "source": q3_bundle["source"],
        "model": q3_bundle["model"],
        "questions": questions,
    }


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


def evaluate_mcq_answer(
    question: Dict[str, Any],
    selected_indices: List[int],
) -> Dict[str, Any]:
    """Deterministic, 100% accurate grading for single-choice and multi-select MCQs."""
    correct_set = set(int(i) for i in (question.get("correct_indices") or []))
    chosen_set = set(int(i) for i in (selected_indices or []))
    explanation = str(question.get("explanation", "")).strip()

    if not chosen_set:
        return {
            "source": "deterministic-mcq",
            "status": "unverified",
            "score": 0,
            "feedback": "No option selected before time expired. " + explanation,
            "follow_up": "",
        }

    if chosen_set == correct_set:
        return {
            "source": "deterministic-mcq",
            "status": "verified",
            "score": 100,
            "feedback": "Correct! " + explanation,
            "follow_up": "",
        }

    if question.get("type") == "multi_mcq" and chosen_set & correct_set:
        wrong_picks = len(chosen_set - correct_set)
        hits = len(chosen_set & correct_set)
        if hits >= 1 and wrong_picks <= 1:
            score = max(30, round((hits / max(1, len(correct_set))) * 80) - wrong_picks * 20)
            return {
                "source": "deterministic-mcq",
                "status": "needs_clarity",
                "score": score,
                "feedback": "Partially correct. " + explanation,
                "follow_up": "",
            }

    return {
        "source": "deterministic-mcq",
        "status": "unverified",
        "score": 0,
        "feedback": "Incorrect selection. " + explanation,
        "follow_up": "",
    }


def evaluate_defense_answer(
    problem_title: str,
    code: str,
    question: Dict[str, Any],
    answer: str,
    reference_solution: str = "",
    selected_indices: Optional[List[int]] = None,
) -> Dict[str, Any]:
    """Grade MCQ deterministically or text answer strictly against the reference solution."""
    if question.get("type") in ("single_mcq", "multi_mcq"):
        return evaluate_mcq_answer(question, selected_indices or [])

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

    # Strict hard triggers — even 1 tab switch, large paste, or 2nd face fails Integrity.
    hard_flags: List[str] = []
    if second_face >= 1:
        hard_flags.append(f"second face detected in frame ({second_face}x)")
    if tab_switches >= 1:
        hard_flags.append(f"tab switch during exam ({tab_switches}x)")
    if paste_bursts >= 1:
        hard_flags.append(f"large paste detected ({paste_bursts}x)")
    if offscreen_sec >= 10.0:
        hard_flags.append(f"prolonged off-screen gaze ({offscreen_sec:.1f}s)")
    if int(cues.get("head_turn_spikes", 0) or 0) >= 5:
        hard_flags.append(f"repeated head turns ({cues.get('head_turn_spikes')}x)")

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
