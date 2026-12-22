"""Automated evaluation suite for SkillPulse.

Verifies:
1. All 8 curated practical problems & randomized hidden test generators.
2. Neutral Trust Card scoring separation across honest vs. bulk-paste vs. low-mastery profiles.
3. Deterministic defense plan & answer evaluator fallbacks (works offline / free-tier safe).
"""

from __future__ import annotations

import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API_DIR = os.path.join(ROOT, "api")
if API_DIR not in sys.path:
    sys.path.insert(0, API_DIR)

import auth  # noqa: E402
import gemini_client  # noqa: E402
import problems  # noqa: E402
import scoring  # noqa: E402

PASSED = 0
FAILED = 0


def check(name: str, condition: bool, detail: str = "") -> None:
    global PASSED, FAILED
    if condition:
        PASSED += 1
        print(f"  [PASS] {name}")
    else:
        FAILED += 1
        print(f"  [FAIL] {name}" + (f" -> {detail}" if detail else ""))


def main() -> int:
    print("SkillPulse Automated Evaluation Suite\n" + "=" * 40)

    # 1. Problem bank & randomized hidden tests
    check("Curated problem count >= 8", len(problems.PROBLEMS) >= 8, f"got {len(problems.PROBLEMS)}")
    for p in problems.PROBLEMS:
        h1 = problems.generate_hidden_tests(p["id"], seed=101)
        h2 = problems.generate_hidden_tests(p["id"], seed=202)
        check(
            f"Hidden tests generated for '{p['id']}'",
            len(h1) >= 3 and len(h2) >= 3 and all("expected" in t and "args" in t for t in h1),
        )

    # Unseen random picker excludes seen IDs
    seen = [p["id"] for p in problems.PROBLEMS[:-1]]
    picked = problems.pick_random_problem(exclude_ids=seen)
    check("Random picker selects unseen problem", picked["id"] == problems.PROBLEMS[-1]["id"], f"got {picked['id']}")

    # 2. Trust Card scorer accuracy on neutral labeled archetypes
    honest = scoring.compute_trust_card(
        public_passed=3,
        public_total=3,
        hidden_passed=3,
        hidden_total=3,
        cues={"tab_switches": 0, "large_paste_count": 0, "offscreen_gaze_sec": 1.0, "second_face_events": 0},
        concept_checks=[
            {"concept": "Core Logic", "status": "verified"},
            {"concept": "Time & Space Complexity", "status": "verified"},
            {"concept": "Edge Cases", "status": "verified"},
            {"concept": "Authenticity Check", "status": "verified"},
        ],
    )
    check("Honest profile -> Strong Evidence (>= 90)", honest["level_code"] == "strong" and honest["total_score"] >= 90, str(honest))

    bulk_paste = scoring.compute_trust_card(
        public_passed=2,
        public_total=2,
        hidden_passed=3,
        hidden_total=3,
        cues={"tab_switches": 2, "large_paste_count": 1, "max_paste_chars": 400, "offscreen_gaze_sec": 12.0, "second_face_events": 0},
        concept_checks=[
            {"concept": "Core Logic", "status": "needs_clarity"},
            {"concept": "Time & Space Complexity", "status": "unverified"},
            {"concept": "Edge Cases", "status": "needs_clarity"},
            {"concept": "Authenticity Check", "status": "needs_clarity"},
        ],
    )
    check("Bulk-paste superficial profile -> Follow-Up Recommended", bulk_paste["level_code"] == "followup", str(bulk_paste))
    check("Honest score > Bulk-paste score by >= 25 pts", honest["total_score"] - bulk_paste["total_score"] >= 25)

    second_face = scoring.compute_trust_card(
        public_passed=2,
        public_total=2,
        hidden_passed=2,
        hidden_total=3,
        cues={"tab_switches": 1, "large_paste_count": 2, "offscreen_gaze_sec": 18.0, "second_face_events": 2},
        concept_checks=[
            {"concept": "Core Logic", "status": "unverified"},
            {"concept": "Time & Space Complexity", "status": "unverified"},
        ],
    )
    check("Second-face + low mastery -> Needs Review", second_face["level_code"] == "review", str(second_face))

    # Neutral language invariant (never labels a person 'cheater' or 'fake')
    all_reasons = " ".join(honest["reasons"] + bulk_paste["reasons"] + second_face["reasons"]).lower()
    check("Neutral language invariant (no 'cheater'/'fake')", "cheater" not in all_reasons and "fake" not in all_reasons)

    # 3. Deterministic fallback defense plan & evaluator
    plan = gemini_client._fallback_defense_plan(
        "Sliding-Window Rate Limiter",
        "function f(a) {\n  const map = new Map();\n  return a;\n}\n",
        {"large_paste_count": 1, "max_paste_chars": 200},
    )
    check("Fallback defense plan produces 4 questions", len(plan["questions"]) == 4)
    check("Paste trigger surfaces in authenticity question", "paste" in plan["questions"][3]["question"].lower())

    ev_strong = gemini_client._fallback_evaluate_answer(
        "I used a Map and a sliding window pointer so eviction stays constant time O(1) and handles empty array edge cases cleanly.",
        "Core Logic",
    )
    check("Fallback evaluator marks strong answer verified", ev_strong["status"] == "verified", str(ev_strong))

    ev_weak = gemini_client._fallback_evaluate_answer("it works", "Core Logic")
    check("Fallback evaluator marks terse answer unverified", ev_weak["status"] == "unverified", str(ev_weak))

    # 4. Auth hashing & HMAC session tokens
    pw_hash = auth.hash_password("secret123")
    check("PBKDF2 password verifies correctly", auth.verify_password("secret123", pw_hash))
    check("PBKDF2 rejects wrong password", not auth.verify_password("wrong", pw_hash))
    tok = auth.create_session_token("jay@example.com", "Jay")
    payload = auth.verify_session_token(tok)
    check("HMAC session token round-trip", bool(payload and payload["email"] == "jay@example.com"))
    check("HMAC rejects tampered token", auth.verify_session_token(tok + "x") is None)

    # 5. Multi-language starter templates
    sample_payload = problems.public_problem_payload(problems.PROBLEMS[0], seed=42)
    check(
        "Multi-language templates (JS, TS, Python)",
        all(k in sample_payload["starter_codes"] for k in ("javascript", "typescript", "python")),
    )

    print("=" * 40)
    print(f"RESULT: {PASSED} passed, {FAILED} failed")
    return 0 if FAILED == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
