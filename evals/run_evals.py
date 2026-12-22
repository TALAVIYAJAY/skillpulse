"""Automated evaluation suite for SkillPulse.

Verifies:
1. 3 rock-solid curated problems with locked headers, editable starters, reference solutions & hidden tests.
2. Strict Trust Card scoring (including empty '{}' + wrong answers -> 0/100 Insufficient Evidence!).
3. Neutral language invariant (never labels a person 'cheater' or 'fake').
4. Auth PBKDF2 hashing & HMAC session tokens.
5. Deterministic fallback planner, evaluator, and PCM->WAV TTS wrapper.
"""

from __future__ import annotations

import base64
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

    # 1. Problem bank & reference solutions never leaked to client
    check("Curated problem count == 3", len(problems.PROBLEMS) == 3, f"got {len(problems.PROBLEMS)}")
    for p in problems.PROBLEMS:
        h = problems.generate_hidden_tests(p["id"], seed=101)
        payload = problems.public_problem_payload(p, seed=42)
        check(
            f"Problem '{p['id']}' has hidden tests + ref solution",
            len(h) >= 3 and bool(p.get("reference_solution")),
        )
        check(
            f"Problem '{p['id']}' keeps reference_solution private",
            "reference_solution" not in payload,
        )
        check(
            f"Problem '{p['id']}' has locked JS/TS/Python headers",
            all(k in payload["locked_headers"] for k in ("javascript", "typescript", "python")),
        )

    # Unseen random picker
    seen = [p["id"] for p in problems.PROBLEMS[:-1]]
    picked = problems.pick_random_problem(exclude_ids=seen)
    check("Random picker selects unseen problem", picked["id"] == problems.PROBLEMS[-1]["id"])

    # 2. Strict Trust Card scoring (including empty '{}' regression test!)
    empty_submission = scoring.compute_trust_card(
        public_passed=0,
        public_total=3,
        hidden_passed=0,
        hidden_total=3,
        cues={"tab_switches": 0, "large_paste_count": 0, "offscreen_gaze_sec": 0, "second_face_events": 0},
        concept_checks=[
            {"concept": "Core Logic", "status": "unverified"},
            {"concept": "Time & Space Complexity", "status": "unverified"},
            {"concept": "Edge Cases", "status": "unverified"},
            {"concept": "Authenticity Check", "status": "unverified"},
        ],
        submitted_code="function foo() { return {}; }",
    )
    check(
        "Empty '{}' + 4 wrong answers scores 0 (Insufficient Evidence)",
        empty_submission["total_score"] == 0 and empty_submission["level"] == "Insufficient Evidence",
        str(empty_submission),
    )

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
        submitted_code="function f(a){const m=new Map();for(const x of a){m.set(x,(m.get(x)||0)+1);}return m;}",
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
        submitted_code="function runTtlCache(ops){const s=new Map();const r=[];for(const o of ops){if(o.type==='set')s.set(o.key,o.value);}return r;}",
    )
    check("Bulk-paste superficial -> FAIL below threshold", bulk_paste["verdict"] == "FAIL", str(bulk_paste))
    check("Honest score > Bulk-paste score by >= 25 pts", honest["total_score"] - bulk_paste["total_score"] >= 25)

    cheating_perfect = scoring.compute_trust_card(
        public_passed=3,
        public_total=3,
        hidden_passed=3,
        hidden_total=3,
        cues={"tab_switches": 0, "large_paste_count": 0, "offscreen_gaze_sec": 0, "second_face_events": 1},
        concept_checks=[
            {"concept": "Core Logic", "status": "verified"},
            {"concept": "Time & Space Complexity", "status": "verified"},
            {"concept": "Edge Cases", "status": "verified"},
            {"concept": "Authenticity Check", "status": "verified"},
        ],
        submitted_code="function twoSum(nums,t){const m=new Map();for(let i=0;i<nums.length;i++){if(m.has(t-nums[i]))return[m.get(t-nums[i]),i];m.set(nums[i],i);}return[];}",
    )
    check(
        "Perfect score + 2nd face detected -> HARD FAIL verdict",
        cheating_perfect["verdict"] == "FAIL" and cheating_perfect["cheating_flagged"] is True,
        str(cheating_perfect),
    )

    tab_switch_perfect = scoring.compute_trust_card(
        public_passed=3,
        public_total=3,
        hidden_passed=3,
        hidden_total=3,
        cues={"tab_switches": 1, "large_paste_count": 0, "offscreen_gaze_sec": 0, "second_face_events": 0},
        concept_checks=[
            {"concept": "Core Logic (MCQ)", "status": "verified"},
            {"concept": "Edge Cases (Multi-Select)", "status": "verified"},
            {"concept": "Code Ownership (Text)", "status": "verified"},
        ],
        submitted_code="function twoSum(nums,t){const m=new Map();for(let i=0;i<nums.length;i++){if(m.has(t-nums[i]))return[m.get(t-nums[i]),i];m.set(nums[i],i);}return[];}",
    )
    check(
        "Perfect score + 1 tab switch -> HARD FAIL verdict",
        tab_switch_perfect["verdict"] == "FAIL" and tab_switch_perfect["cheating_flagged"] is True,
        str(tab_switch_perfect),
    )

    # Neutral language invariant
    all_reasons = " ".join(empty_submission["reasons"] + honest["reasons"] + bulk_paste["reasons"]).lower()
    check("Neutral language invariant (no 'cheater'/'fake')", "cheater" not in all_reasons and "fake" not in all_reasons)

    # 3. Auth hashing & HMAC tokens
    pw_hash = auth.hash_password("secret123")
    check("PBKDF2 password verifies correctly", auth.verify_password("secret123", pw_hash))
    check("PBKDF2 rejects wrong password", not auth.verify_password("wrong", pw_hash))
    tok = auth.create_session_token("jay@example.com", "Jay")
    payload = auth.verify_session_token(tok)
    check("HMAC session token round-trip", bool(payload and payload["email"] == "jay@example.com"))
    check("HMAC rejects tampered token", auth.verify_session_token(tok + "x") is None)

    # 4. PCM -> WAV header wrapper
    fake_pcm = b"\x00\x00" * 480
    wav_b64 = gemini_client._pcm_to_wav_base64(fake_pcm, sample_rate=24000)
    wav_bytes = base64.b64decode(wav_b64)
    check("PCM->WAV produces valid RIFF/WAVE header", wav_bytes[:4] == b"RIFF" and wav_bytes[8:12] == b"WAVE")

    # 5. Evaluator fallback & deterministic MCQ grading
    ev_weak = gemini_client._fallback_evaluate_answer("idk", "Core Logic")
    check("Weak answer marked unverified with score 0", ev_weak["status"] == "unverified" and ev_weak["score"] == 0)

    sample_mcq = problems.PROBLEMS[0]["defense_mcqs"][0]
    mcq_ok = gemini_client.evaluate_mcq_answer(sample_mcq, [0])
    mcq_bad = gemini_client.evaluate_mcq_answer(sample_mcq, [2])
    check("Single MCQ deterministic pass/fail", mcq_ok["score"] == 100 and mcq_bad["score"] == 0)

    sample_multi = problems.PROBLEMS[0]["defense_mcqs"][1]
    multi_ok = gemini_client.evaluate_mcq_answer(sample_multi, sample_multi["correct_indices"])
    multi_bad = gemini_client.evaluate_mcq_answer(sample_multi, [3])
    check("Multi-select MCQ deterministic pass/fail", multi_ok["score"] == 100 and multi_bad["score"] == 0)

    plan = gemini_client.generate_defense_plan(problems.PROBLEMS[0], "def two_sum(n,t):\n  return []", 0, 3, 0, 3, {})
    check(
        "Defense plan has 3 questions (30s single, 30s multi, 60s text)",
        len(plan["questions"]) == 3
        and plan["questions"][0]["type"] == "single_mcq"
        and plan["questions"][0]["time_limit_sec"] == 30
        and plan["questions"][1]["type"] == "multi_mcq"
        and plan["questions"][1]["time_limit_sec"] == 30
        and plan["questions"][2]["type"] == "text"
        and plan["questions"][2]["time_limit_sec"] == 60,
        str([q.get("type") for q in plan["questions"]]),
    )

    print("=" * 40)
    print(f"RESULT: {PASSED} passed, {FAILED} failed")
    return 0 if FAILED == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
