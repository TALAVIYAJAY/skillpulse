"""Neutral, evidence-first scoring engine for SkillPulse Trust Cards.

Fixes trivial/empty submission inflation:
- 'unverified' concept answers receive 0 pts (no floor bonus).
- Empty, stub ('{}'), or zero-hidden-pass submissions cap session integrity signals at 0.
- Never labels a person as a 'cheater' or 'fake'.
"""

from __future__ import annotations

import re
from typing import Any, Dict, List


def _is_trivial_code(code: str) -> bool:
    """Return True if submitted body contains no real algorithmic logic."""
    if not code:
        return True
    # Strip comments and whitespace
    cleaned = re.sub(r"//.*", "", code)
    cleaned = re.sub(r"#.*", "", cleaned)
    cleaned = re.sub(r"/\*[\s\S]*?\*/", "", cleaned)
    cleaned = re.sub(r"\s+", "", cleaned)
    if len(cleaned) < 28:
        return True
    # Detect bare empty stubs like function foo(){return [];} or pass/{}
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
) -> Dict[str, Any]:
    """Compute a 0-100 Confidence & Mastery score with explainable reasons."""
    trivial_code = _is_trivial_code(submitted_code) if submitted_code != "" else False

    # 1. Code correctness (35 pts)
    pub_ratio = (public_passed / public_total) if public_total > 0 else 0.0
    hid_ratio = (hidden_passed / hidden_total) if hidden_total > 0 else 0.0
    if trivial_code:
        correctness_score = 0
    else:
        correctness_score = round((pub_ratio * 10) + (hid_ratio * 25))

    # 2. Concept defense mastery (45 pts) — unverified strictly earns 0 pts.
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
    defense_score = round(avg_mastery * 45)

    # 3. Session integrity signals (20 pts) — ONLY awarded when meaningful work passed tests.
    tab_switches = int(cues.get("tab_switches", 0) or 0)
    paste_bursts = int(cues.get("large_paste_count", 0) or 0)
    max_paste_chars = int(cues.get("max_paste_chars", 0) or 0)
    offscreen_sec = float(cues.get("offscreen_gaze_sec", 0) or 0)
    second_face_events = int(cues.get("second_face_events", 0) or 0)
    head_turn_spikes = int(cues.get("head_turn_spikes", 0) or 0)

    if trivial_code or hidden_passed == 0:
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

    # Neutral recommendation status
    if total_score >= 78 and defense_score >= 30 and second_face_events == 0 and hidden_passed > 0:
        level = "Strong Evidence"
        level_code = "strong"
    elif total_score >= 55 and hidden_passed > 0:
        level = "Follow-Up Recommended"
        level_code = "followup"
    elif total_score < 20:
        level = "Insufficient Evidence"
        level_code = "review"
    else:
        level = "Needs Review"
        level_code = "review"

    reasons: List[str] = []
    if trivial_code:
        reasons.append("Submission contained minimal or empty code — no correctness or signal credit awarded.")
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

    if not trivial_code and hidden_passed > 0:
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

    if second_face_events > 0:
        reasons.append(
            f"Local detector noted {second_face_events} frame(s) with more than one face — ask candidate about environment."
        )

    return {
        "total_score": total_score,
        "level": level,
        "level_code": level_code,
        "breakdown": {
            "correctness": correctness_score,
            "correctness_max": 35,
            "defense_mastery": defense_score,
            "defense_max": 45,
            "session_signals": integrity_score,
            "signals_max": 20,
        },
        "reasons": reasons[:5],
    }
