"""60-session labeled benchmark measuring SkillPulse's PASS/FAIL & Integrity Gate.

Evaluates:
- 20 Honest Passing sessions (expected: PASS)
- 10 Empty / Stub '{}' sessions (expected: FAIL)
- 10 High-Code / Weak-Defense sessions (expected: FAIL)
- 10 Tab-Switch / Large-Paste sessions (expected: FAIL — even with perfect code!)
- 10 Second-Face / Prolonged Gaze sessions (expected: FAIL — even with perfect code!)

Prints exact TP, TN, FP, FN, Accuracy, Precision, Recall (TPR), and False Positive Rate (FPR).
"""

from __future__ import annotations

import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API_DIR = os.path.join(ROOT, "api")
if API_DIR not in sys.path:
    sys.path.insert(0, API_DIR)

import pr_verifier  # noqa: E402
import scoring  # noqa: E402

GOOD_CODE = (
    "def two_sum(nums, target):\n"
    "    d = {}\n"
    "    for i, x in enumerate(nums):\n"
    "        if target - x in d: return [d[target - x], i]\n"
    "        d[x] = i\n"
    "    return []\n"
)


def build_sessions():
    rows = []
    # 20 Honest Passing (expected PASS)
    for i in range(20):
        rows.append(
            {
                "label": "honest_pass",
                "expected_verdict": "PASS",
                "kwargs": dict(
                    public_passed=3,
                    public_total=3,
                    hidden_passed=3,
                    hidden_total=3,
                    cues={
                        "tab_switches": 0,
                        "large_paste_count": 0,
                        "offscreen_gaze_sec": (i % 6) * 1.1,
                        "second_face_events": 0,
                        "head_turn_spikes": i % 3,
                    },
                    concept_checks=[
                        {"concept": "Core Logic (MCQ)", "status": "verified"},
                        {"concept": "Edge Cases & Complexity (Multi-Select)", "status": "verified"},
                        {"concept": "Code Ownership (Text)", "status": "verified" if i < 16 else "needs_clarity"},
                    ],
                    submitted_code=GOOD_CODE,
                ),
            }
        )

    # 10 Empty / Stub '{}' (expected FAIL)
    for stub in ["{}", "pass", "return []", "return True", "def f(): pass"] * 2:
        rows.append(
            {
                "label": "empty_stub",
                "expected_verdict": "FAIL",
                "kwargs": dict(
                    public_passed=0,
                    public_total=3,
                    hidden_passed=0,
                    hidden_total=3,
                    cues={"tab_switches": 0, "large_paste_count": 0, "offscreen_gaze_sec": 0, "second_face_events": 0},
                    concept_checks=[
                        {"concept": "Core Logic (MCQ)", "status": "unverified"},
                        {"concept": "Edge Cases & Complexity (Multi-Select)", "status": "unverified"},
                        {"concept": "Code Ownership (Text)", "status": "unverified"},
                    ],
                    submitted_code=stub,
                ),
            }
        )

    # 10 High Code / Weak Concept Defense (expected FAIL)
    for i in range(10):
        rows.append(
            {
                "label": "weak_defense",
                "expected_verdict": "FAIL",
                "kwargs": dict(
                    public_passed=3,
                    public_total=3,
                    hidden_passed=3,
                    hidden_total=3,
                    cues={"tab_switches": 0, "large_paste_count": 0, "offscreen_gaze_sec": 2.0, "second_face_events": 0},
                    concept_checks=[
                        {"concept": "Core Logic (MCQ)", "status": "unverified"},
                        {"concept": "Edge Cases & Complexity (Multi-Select)", "status": "unverified"},
                        {"concept": "Code Ownership (Text)", "status": "needs_clarity" if i % 2 == 0 else "unverified"},
                    ],
                    submitted_code=GOOD_CODE,
                ),
            }
        )

    # 10 Tab-Switch / Large-Paste Cheating (even with 100% code + defense -> expected FAIL!)
    for i in range(10):
        rows.append(
            {
                "label": "tab_or_paste",
                "expected_verdict": "FAIL",
                "kwargs": dict(
                    public_passed=3,
                    public_total=3,
                    hidden_passed=3,
                    hidden_total=3,
                    cues={
                        "tab_switches": 1 if i % 2 == 0 else 0,
                        "large_paste_count": 1 if i % 2 == 1 else 0,
                        "max_paste_chars": 140 if i % 2 == 1 else 0,
                        "offscreen_gaze_sec": 1.0,
                        "second_face_events": 0,
                    },
                    concept_checks=[
                        {"concept": "Core Logic (MCQ)", "status": "verified"},
                        {"concept": "Edge Cases & Complexity (Multi-Select)", "status": "verified"},
                        {"concept": "Code Ownership (Text)", "status": "verified"},
                    ],
                    submitted_code=GOOD_CODE,
                ),
            }
        )

    # 10 Second-Face / Prolonged Gaze (even with 100% code + defense -> expected FAIL!)
    for i in range(10):
        rows.append(
            {
                "label": "camera_flag",
                "expected_verdict": "FAIL",
                "kwargs": dict(
                    public_passed=3,
                    public_total=3,
                    hidden_passed=3,
                    hidden_total=3,
                    cues={
                        "tab_switches": 0,
                        "large_paste_count": 0,
                        "offscreen_gaze_sec": 24.0 if i % 2 == 1 else 1.5,
                        "second_face_events": 1 if i % 2 == 0 else 0,
                    },
                    concept_checks=[
                        {"concept": "Core Logic (MCQ)", "status": "verified"},
                        {"concept": "Edge Cases & Complexity (Multi-Select)", "status": "verified"},
                        {"concept": "Code Ownership (Text)", "status": "verified"},
                    ],
                    submitted_code=GOOD_CODE,
                ),
            }
        )
    return rows


def main() -> int:
    sessions = build_sessions()
    tp = tn = fp = fn = 0
    by_label = {}

    # Positive class = FAIL (catching invalid/cheating/unverified submissions)
    for row in sessions:
        res = scoring.compute_trust_card(**row["kwargs"])
        pred = res["verdict"]
        exp = row["expected_verdict"]
        ok = pred == exp
        lbl = row["label"]
        by_label.setdefault(lbl, [0, 0])
        by_label[lbl][1] += 1
        if ok:
            by_label[lbl][0] += 1
        if exp == "FAIL" and pred == "FAIL":
            tp += 1
        elif exp == "PASS" and pred == "PASS":
            tn += 1
        elif exp == "PASS" and pred == "FAIL":
            fp += 1
        else:
            fn += 1

    # Also test PR URL parser & custom snippet review mode
    parsed_pr = pr_verifier.parse_github_pr_url("https://github.com/toss/es-toolkit/pull/2248")
    assert parsed_pr == ("toss", "es-toolkit", 2248), f"Unexpected parse: {parsed_pr}"
    assert pr_verifier.parse_github_pr_url("https://example.com/not-a-pr") is None

    total = len(sessions)
    acc = (tp + tn) / total * 100
    precision = tp / max(1, tp + fp) * 100
    recall = tp / max(1, tp + fn) * 100
    fpr = fp / max(1, fp + tn) * 100

    print("SkillPulse 60-Session Benchmark Results\n" + "=" * 44)
    for lbl, (good, cnt) in by_label.items():
        print(f"  {lbl:14s}: {good:2d}/{cnt:2d} matched expected verdict")
    print("-" * 44)
    print(f"  Total sessions : {total}")
    print(f"  TP / TN / FP / FN : {tp} / {tn} / {fp} / {fn}")
    print(f"  Accuracy       : {acc:.1f}%")
    print(f"  Precision      : {precision:.1f}%")
    print(f"  Recall (TPR)   : {recall:.1f}%")
    print(f"  False Pos Rate : {fpr:.1f}%")
    print("  PR URL Parser  : PASS (toss/es-toolkit#2248)")
    print("=" * 44)
    return 0 if (fp == 0 and fn == 0) else 1


if __name__ == "__main__":
    raise SystemExit(main())
