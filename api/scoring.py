"""Neutral, evidence-first scoring engine with explicit PASS / FAIL verdict gate.

Pass requires BOTH criteria:
1. Minimum score >= 70/100 AND at least 1 hidden test passed (and non-trivial code).
2. Integrity / non-cheating check passed (hard camera/behavior triggers + Gemini AI log review).

Even a 100/100 technical score produces verdict = "FAIL" if cheating is flagged!
"""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

MIN_PASS_SCORE = 70


def _is_trivial_code(code: str) -> bool:
    """Return True if submitted body contains no real algorithmic logic."""
    if not code:
        return True
    cleaned = re.sub(r"//.*", "", code)
    cleaned = re.sub(r"#.*", "", cleaned)
    cleaned = re.sub(r"/\*[\s\S]*?\*/", "", cleaned)
    cleaned = re.sub(r"\s+", "", cleaned)
    if len(cleaned) < 28:
        return True
    stripped_alnum = re.sub(r"[^a-zA-Z0-9]", "", cleaned)
    if stripped_alnum in ("", "pass", "return", "returnTrue", "returnFalse", "returnNone", "returnnull"):
        return True
    return False


def compute_trust_card(
    public_passed: int,
    public_total: int,
    hidden_passed: int,
    hidden_total: int,
    cues: Dict[str, Any],
    concept_checks: List[Dict[str, Any]],
    submitted_code: str = "",
    integrity_review: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Compute a 0-100 score + hard PASS/FAIL verdict based on score AND integrity."""
    trivial_code = _is_trivial_code(submitted_code) if submitted_code != "" else False

    # 1. Code correctness (35 pts) — or scaled Defense-only (80 pts) in PR/Snippet review mode
    is_review_mode = public_total == 0 and hidden_total == 0
    if is_review_mode:
        correctness_score = 0
        correctness_max = 0
        defense_max = 80
        hid_ratio = 1.0 if not trivial_code else 0.0
    else:
        pub_ratio = (public_passed / public_total) if public_total > 0 else 0.0
        hid_ratio = (hidden_passed / hidden_total) if hidden_total > 0 else 0.0
        correctness_score = 0 if trivial_code else round((pub_ratio * 10) + (hid_ratio * 25))
        correctness_max = 35
        defense_max = 45

    # 2. Concept defense mastery — unverified strictly earns 0 pts.
    status_points = {
        "verified": 1.0,
        "needs_clarity": 0.5,
        "unverified": 0.0,
    }
    if concept_checks:
        avg_mastery = sum(
            status_points.get(str(c.get("status", "unverified")).lower(), 0.0)
            for c in concept_checks
        ) / len(concept_checks)
    else:
        avg_mastery = 0.0
    defense_score = round(avg_mastery * defense_max)

    # 3. Session integrity signals (20 pts)
    tab_switches = int(cues.get("tab_switches", 0) or 0)
    paste_bursts = int(cues.get("large_paste_count", 0) or 0)
    max_paste_chars = int(cues.get("max_paste_chars", 0) or 0)
    offscreen_sec = float(cues.get("offscreen_gaze_sec", 0) or 0)
    second_face_events = int(cues.get("second_face_events", 0) or 0)
    head_turn_spikes = int(cues.get("head_turn_spikes", 0) or 0)

    if trivial_code or (not is_review_mode and hidden_passed == 0):
        integrity_score = 0
    else:
        integrity_score = 20
        integrity_score -= min(6, paste_bursts * 3)
        integrity_score -= min(5, tab_switches * 2)
        integrity_score -= min(4, int(offscreen_sec // 8) * 2)
        integrity_score -= min(5, second_face_events * 5)
        integrity_score -= min(2, head_turn_spikes // 4)
        integrity_score = max(0, integrity_score)

    total_score = max(0, min(100, correctness_score + defense_score + integrity_score))

    # Strict hard integrity triggers (unambiguous signals only; head turns go to AI context)
    hard_flags: List[str] = []
    if second_face_events >= 1:
        hard_flags.append(f"Second face detected ({second_face_events}x)")
    if tab_switches >= 1:
        hard_flags.append(f"Tab switch during exam ({tab_switches}x)")
    if paste_bursts >= 1:
        hard_flags.append(f"Large paste detected ({paste_bursts}x, max {max_paste_chars} chars)")
    if offscreen_sec >= 20.0:
        hard_flags.append(f"Prolonged off-screen gaze ({offscreen_sec:.1f}s)")

    ai_flagged = bool((integrity_review or {}).get("cheating_detected", False))
    cheating_flagged = bool(hard_flags) or ai_flagged
    score_passed = (
        (total_score >= MIN_PASS_SCORE)
        and (not trivial_code)
        and (is_review_mode or hidden_passed > 0)
    )
    integrity_passed = not cheating_flagged

    # Final hard PASS / FAIL verdict
    if score_passed and integrity_passed:
        verdict = "PASS"
        verdict_reason = f"Met minimum score ({total_score}/{MIN_PASS_SCORE}+) and passed integrity review."
        level = "Pass · Strong Evidence"
        level_code = "strong"
    elif cheating_flagged:
        verdict = "FAIL"
        flag_text = ", ".join(hard_flags) if hard_flags else (integrity_review or {}).get("summary", "High cheating risk flagged by AI")
        verdict_reason = (
            f"Integrity check failed ({flag_text}). Automatic FAIL even with score {total_score}/100."
        )
        level = "Fail · Integrity Violation"
        level_code = "review"
    else:
        verdict = "FAIL"
        verdict_reason = (
            f"Did not meet minimum passing criteria (score {total_score}/{MIN_PASS_SCORE} required, {hidden_passed}/{hidden_total} hidden tests passed)."
        )
        level = "Insufficient Evidence" if total_score < 20 else "Fail · Below Threshold"
        level_code = "review"

    ai_summary = (integrity_review or {}).get("summary") or (
        "Flagged: " + ", ".join(hard_flags) if hard_flags else "No severe integrity flags detected."
    )

    criteria = [
        {
            "name": f"Minimum Score (>= {MIN_PASS_SCORE}/100 & hidden tests)",
            "passed": score_passed,
            "detail": f"Score {total_score}/100 · Hidden {hidden_passed}/{hidden_total}",
        },
        {
            "name": "Integrity & Non-Cheating Check",
            "passed": integrity_passed,
            "detail": ai_summary,
        },
    ]

    reasons: List[str] = []
    if trivial_code:
        reasons.append("Submission contained minimal or empty code — no correctness or signal credit awarded.")
    elif is_review_mode:
        reasons.append("PR / Code Snippet ownership review mode (diff inspected directly, no untrusted code executed).")
    elif hid_ratio == 1.0:
        reasons.append(f"Passed all {hidden_total} randomized hidden edge-case tests.")
    else:
        reasons.append(
            f"Passed {hidden_passed}/{hidden_total} hidden tests ({public_passed}/{public_total} public)."
        )

    verified_count = sum(1 for c in concept_checks if c.get("status") == "verified")
    clarity_count = sum(1 for c in concept_checks if c.get("status") == "needs_clarity")
    if concept_checks:
        reasons.append(
            f"Concept defense: {verified_count}/{len(concept_checks)} verified"
            + (f", {clarity_count} partially clarified." if clarity_count else ".")
        )

    if cheating_flagged:
        reasons.append(verdict_reason)
    elif not trivial_code and hidden_passed > 0:
        if paste_bursts > 0:
            reasons.append(
                f"Observed {paste_bursts} large paste event(s) (largest: {max_paste_chars} chars) — prompted targeted walkthrough."
            )
        else:
            reasons.append("Solution was typed progressively with zero large paste bursts.")

    if tab_switches > 0 or offscreen_sec >= 8:
        reasons.append(
            f"Attention cues recorded {tab_switches} tab switch(es) and {offscreen_sec:.1f}s off-screen gaze (no video stored)."
        )

    return {
        "verdict": verdict,
        "verdict_reason": verdict_reason,
        "min_pass_score": MIN_PASS_SCORE,
        "cheating_flagged": cheating_flagged,
        "criteria": criteria,
        "integrity_review": integrity_review
        or {
            "source": "rule",
            "cheating_detected": cheating_flagged,
            "risk": "high" if cheating_flagged else "low",
            "summary": ai_summary,
        },
        "total_score": total_score,
        "level": level,
        "level_code": level_code,
        "breakdown": {
            "correctness": correctness_score,
            "correctness_max": correctness_max,
            "defense_mastery": defense_score,
            "defense_max": defense_max,
            "session_signals": integrity_score,
            "signals_max": 20,
        },
        "reasons": reasons[:5],
    }
