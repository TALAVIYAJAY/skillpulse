"""Single rock-solid coding challenge: Two Sum (Easy — Hash Map).

Includes:
- Locked uneditable function signatures for JavaScript, TypeScript, and Python 3
- Clear '# Write your code below' / '// Write your code below' editable region
- Server-side reference solution passed to Gemini for strict grading (never sent to browser)
- Fresh randomized hidden edge-case tests per session
- Sharp Single-Choice MCQ (30s) + Multi-Select MCQ (30s) + Text Defense (60s)
"""

from __future__ import annotations

import random
from typing import Any, Dict, List, Optional

PROBLEMS: List[Dict[str, Any]] = [
    {
        "id": "two-sum",
        "title": "Two Sum",
        "track": "Hash Map",
        "difficulty": "Easy",
        "estimated_minutes": 2,
        "function_name": "twoSum",
        "python_function_name": "two_sum",
        "description": (
            "Given an array of integers `nums` and an integer `target`, return the "
            "**indices** of the two distinct numbers such that they add up to `target`.\n\n"
            "Return the two indices in ascending order `[i, j]` where `i < j`. "
            "Each input is guaranteed to have exactly one valid answer, and you may not use the same element twice.\n\n"
            "Example 1:\n"
            "  Input: nums = [2, 7, 11, 15], target = 9\n"
            "  Output: [0, 1]  (2 + 7 = 9)\n\n"
            "Example 2:\n"
            "  Input: nums = [3, 2, 4], target = 6\n"
            "  Output: [1, 2]  (2 + 4 = 6)\n\n"
            "Example 3:\n"
            "  Input: nums = [3, 3], target = 6\n"
            "  Output: [0, 1]  (3 + 3 = 6)"
        ),
        "constraints": [
            "2 <= nums.length <= 10,000",
            "Values may be negative, zero, or duplicated (e.g., [3, 3], target = 6)",
            "Target O(n) time and O(n) space using a Hash Map / dict",
        ],
        "locked_headers": {
            "javascript": "function twoSum(nums, target) {",
            "typescript": "function twoSum(nums: number[], target: number): number[] {",
            "python": "def two_sum(nums, target):",
        },
        "locked_footers": {
            "javascript": "}",
            "typescript": "}",
            "python": "",
        },
        "editable_starters": {
            "javascript": "  // Write your code below (return [i, j] with i < j)\n  ",
            "typescript": "  // Write your code below (return [i, j] with i < j)\n  ",
            "python": "    # Write your code below (return [i, j] with i < j)\n    ",
        },
        "reference_solution": """def two_sum(nums, target):
    seen = {}
    for i, num in enumerate(nums):
        complement = target - num
        if complement in seen:
            return [seen[complement], i]
        seen[num] = i
    return []
# Time: O(n) single pass with Hash Map/dict; Space: O(n).
# Checking complement BEFORE inserting prevents reusing the same index (e.g., [3, 2, 4], target = 6)
# while still correctly matching duplicate values (e.g., [3, 3], target = 6 -> [0, 1]).""",
        "public_tests": [
            {
                "name": "Example 1: [2, 7, 11, 15], target 9",
                "args": [[2, 7, 11, 15], 9],
                "expected": [0, 1],
            },
            {
                "name": "Example 2: [3, 2, 4], target 6",
                "args": [[3, 2, 4], 6],
                "expected": [1, 2],
            },
            {
                "name": "Example 3: [3, 3], target 6",
                "args": [[3, 3], 6],
                "expected": [0, 1],
            },
        ],
        "concepts": [
            "Core Logic (MCQ)",
            "Edge Cases & Complexity (Multi-Select)",
            "Code Ownership (Text)",
        ],
        "defense_mcqs": [
            {
                "id": "q1",
                "type": "single_mcq",
                "concept": "Core Logic (MCQ)",
                "time_limit_sec": 30,
                "line_start": 1,
                "line_end": 8,
                "question": "Suppose `nums = [3, 2, 4]` and `target = 6`. In a single-pass Hash Map Two Sum solution, what goes wrong if you insert `seen[num] = i` BEFORE checking `target - num`?",
                "options": [
                    "At index 0 (num = 3), it matches itself and wrongly returns [0, 0]",
                    "It throws a runtime error because the map is empty",
                    "It always returns indices in descending order [2, 1]",
                    "It turns the time complexity into O(n log n)",
                ],
                "correct_indices": [0],
                "explanation": "Checking before inserting guarantees we never pair an element with its own index ([0, 0]) while still handling real duplicates like [3, 3].",
            },
            {
                "id": "q2",
                "type": "multi_mcq",
                "concept": "Edge Cases & Complexity (Multi-Select)",
                "time_limit_sec": 30,
                "line_start": 1,
                "line_end": 10,
                "question": "Which statements are TRUE about the optimal single-pass Hash Map Two Sum solution? (Select ALL that apply)",
                "options": [
                    "Time complexity is O(n) on average with O(n) extra space",
                    "It handles negative numbers and zeros (e.g., [-3, 4, 3, 90], target = 0)",
                    "It returns [0, 1] for duplicate values [3, 3] with target = 6",
                    "If you sort `nums` first, the original indices stay unchanged",
                ],
                "correct_indices": [0, 1, 2],
                "explanation": "Single-pass Hash Map is O(n) time/space and handles negatives, zeros, and duplicates. Sorting `nums` directly destroys original indices unless you store (value, index) pairs.",
            },
        ],
    },
]

PROBLEM_MAP: Dict[str, Dict[str, Any]] = {p["id"]: p for p in PROBLEMS}


def _solve_two_sum(nums: List[int], target: int) -> List[int]:
    seen: Dict[int, int] = {}
    for i, num in enumerate(nums):
        comp = target - num
        if comp in seen:
            return [seen[comp], i]
        seen[num] = i
    return []


def generate_hidden_tests(problem_id: str, seed: Optional[int] = None) -> List[Dict[str, Any]]:
    """Generate fresh randomized hidden edge-case tests for every session."""
    rng = random.Random(seed)
    vals = rng.sample(range(-20, 40), 7)
    i, j = sorted(rng.sample(range(len(vals)), 2))
    target = vals[i] + vals[j]
    cases = [
        ("Hidden: negative numbers", [[-3, 4, 3, 90], 0]),
        ("Hidden: zero pair", [[0, 4, 3, 0], 0]),
        ("Hidden: randomized array", [vals, target]),
    ]
    return [{"name": n, "args": a, "expected": _solve_two_sum(*a)} for n, a in cases]


def pick_random_problem(exclude_ids: Optional[List[str]] = None) -> Dict[str, Any]:
    return PROBLEMS[0]


def public_problem_payload(problem: Dict[str, Any], seed: Optional[int] = None) -> Dict[str, Any]:
    """Never includes reference_solution or MCQ correct_indices in client responses."""
    hidden = generate_hidden_tests(problem["id"], seed=seed)
    return {
        "id": problem["id"],
        "title": problem["title"],
        "track": problem["track"],
        "difficulty": problem["difficulty"],
        "estimated_minutes": problem["estimated_minutes"],
        "function_name": problem["function_name"],
        "python_function_name": problem["python_function_name"],
        "description": problem["description"],
        "constraints": problem["constraints"],
        "locked_headers": problem["locked_headers"],
        "locked_footers": problem["locked_footers"],
        "editable_starters": problem["editable_starters"],
        "starter_code": f"{problem['locked_headers']['javascript']}\n{problem['editable_starters']['javascript']}\n{problem['locked_footers']['javascript']}",
        "starter_codes": {
            lang: (
                f"{problem['locked_headers'][lang]}\n{problem['editable_starters'][lang]}"
                + (f"\n{problem['locked_footers'][lang]}" if problem["locked_footers"][lang] else "")
            )
            for lang in ("javascript", "typescript", "python")
        },
        "public_tests": problem["public_tests"],
        "hidden_tests": hidden,
        "hidden_test_count": len(hidden),
        "concepts": problem["concepts"],
    }
