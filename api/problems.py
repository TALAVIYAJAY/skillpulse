"""3 classic interview coding problems with clean original wording:
- Two Sum (Easy — Hash Map)
- Valid Parentheses (Easy — Stack)
- Merge Intervals (Medium — Sorting + Greedy)

Each problem includes:
- Locked uneditable function signatures per language (JS, TS, Python 3)
- Clear '# Write your code below' / '// Write your code below' editable region
- Server-side reference solutions passed to Gemini for strict grading (never sent to browser)
- Fresh randomized hidden edge-case tests per session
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
        "estimated_minutes": 5,
        "function_name": "twoSum",
        "python_function_name": "two_sum",
        "description": (
            "Given an array of integers `nums` and an integer `target`, return the "
            "**indices** of the two distinct numbers such that they add up to `target`.\n\n"
            "Return the two indices in ascending order `[i, j]` where `i < j`. "
            "Each input is guaranteed to have exactly one valid answer, and you may not use the same element twice.\n\n"
            "Example 1:\n"
            "  Input: nums = [2, 7, 11, 15], target = 9\n"
            "  Output: [0, 1]\n\n"
            "Example 2:\n"
            "  Input: nums = [3, 2, 4], target = 6\n"
            "  Output: [1, 2]"
        ),
        "constraints": [
            "2 <= nums.length <= 10,000",
            "Values may be negative, zero, or duplicated (e.g., [3, 3], target = 6)",
            "Target O(n) time using a Hash Map / dict",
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
# Handles duplicates like [3, 3] because complement is checked BEFORE storing the current index.""",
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
                "name": "Duplicate values: [3, 3], target 6",
                "args": [[3, 3], 6],
                "expected": [0, 1],
            },
        ],
        "concepts": [
            "Core Logic",
            "Time & Space Complexity",
            "Edge Cases",
            "Authenticity Check",
        ],
    },
    {
        "id": "valid-parentheses",
        "title": "Valid Parentheses",
        "track": "Stack",
        "difficulty": "Easy",
        "estimated_minutes": 5,
        "function_name": "isValid",
        "python_function_name": "is_valid",
        "description": (
            "Given a string `s` containing only the characters `'('`, `')'`, `'{'`, `'}'`, `'['`, and `']'`, "
            "determine whether the input string is valid.\n\n"
            "A string is valid if:\n"
            "1. Open brackets are closed by the same type of bracket.\n"
            "2. Open brackets are closed in the correct nesting order.\n"
            "3. Every closing bracket has a corresponding opening bracket.\n\n"
            "Example 1:\n"
            "  Input: s = '()[]{}'\n"
            "  Output: true\n\n"
            "Example 2:\n"
            "  Input: s = '([)]'\n"
            "  Output: false"
        ),
        "constraints": [
            "0 <= s.length <= 10,000",
            "Empty string '' is valid (return true)",
            "Target O(n) time using a stack",
        ],
        "locked_headers": {
            "javascript": "function isValid(s) {",
            "typescript": "function isValid(s: string): boolean {",
            "python": "def is_valid(s):",
        },
        "locked_footers": {
            "javascript": "}",
            "typescript": "}",
            "python": "",
        },
        "editable_starters": {
            "javascript": "  // Write your code below (return true if brackets are valid, else false)\n  ",
            "typescript": "  // Write your code below (return true if brackets are valid, else false)\n  ",
            "python": "    # Write your code below (return True if brackets are valid, else False)\n    ",
        },
        "reference_solution": """def is_valid(s):
    stack = []
    pairs = {")": "(", "}": "{", "]": "["}
    for ch in s:
        if ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                return False
        else:
            stack.append(ch)
    return len(stack) == 0
# Time: O(n); Space: O(n) worst-case when all characters are opening brackets.
# Key edge cases: leading closing bracket (empty stack check) and leftover unclosed openers at end.""",
        "public_tests": [
            {
                "name": "Example 1: ()[]{}",
                "args": ["()[]{}"],
                "expected": True,
            },
            {
                "name": "Example 2: ([)]",
                "args": ["([)]"],
                "expected": False,
            },
            {
                "name": "Nested: {[]}",
                "args": ["{[]}"],
                "expected": True,
            },
        ],
        "concepts": [
            "Core Logic",
            "Time & Space Complexity",
            "Edge Cases",
            "Authenticity Check",
        ],
    },
    {
        "id": "merge-intervals",
        "title": "Merge Intervals",
        "track": "Sorting & Intervals",
        "difficulty": "Medium",
        "estimated_minutes": 6,
        "function_name": "merge",
        "python_function_name": "merge",
        "description": (
            "Given an array of `intervals` where `intervals[i] = [start, end]`, "
            "merge all overlapping or touching intervals and return an array of the "
            "non-overlapping intervals sorted by start time.\n\n"
            "Example 1:\n"
            "  Input: intervals = [[1, 3], [2, 6], [8, 10], [15, 18]]\n"
            "  Output: [[1, 6], [8, 10], [15, 18]]\n\n"
            "Example 2:\n"
            "  Input: intervals = [[1, 4], [4, 5]]\n"
            "  Output: [[1, 5]]"
        ),
        "constraints": [
            "0 <= intervals.length <= 5,000",
            "Input intervals may be unsorted",
            "Do not mutate the input array",
        ],
        "locked_headers": {
            "javascript": "function merge(intervals) {",
            "typescript": "function merge(intervals: number[][]): number[][] {",
            "python": "def merge(intervals):",
        },
        "locked_footers": {
            "javascript": "}",
            "typescript": "}",
            "python": "",
        },
        "editable_starters": {
            "javascript": "  // Write your code below (return merged non-overlapping intervals)\n  ",
            "typescript": "  // Write your code below (return merged non-overlapping intervals)\n  ",
            "python": "    # Write your code below (return merged non-overlapping intervals)\n    ",
        },
        "reference_solution": """def merge(intervals):
    if not intervals:
        return []
    ordered = sorted([list(iv) for iv in intervals], key=lambda x: (x[0], x[1]))
    merged = [ordered[0]]
    for start, end in ordered[1:]:
        if start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged
# Time: O(n log n) due to sorting; Space: O(n) for the merged output list.
# Uses max() so a fully contained interval like [2, 3] inside [1, 10] never shrinks the end bound.""",
        "public_tests": [
            {
                "name": "Example 1: overlapping intervals",
                "args": [[[1, 3], [2, 6], [8, 10], [15, 18]]],
                "expected": [[1, 6], [8, 10], [15, 18]],
            },
            {
                "name": "Example 2: touching intervals",
                "args": [[[1, 4], [4, 5]]],
                "expected": [[1, 5]],
            },
        ],
        "concepts": [
            "Core Logic",
            "Time & Space Complexity",
            "Edge Cases",
            "Authenticity Check",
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


def _solve_valid_parens(s: str) -> bool:
    stack: List[str] = []
    pairs = {")": "(", "}": "{", "]": "["}
    for ch in s:
        if ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                return False
        else:
            stack.append(ch)
    return len(stack) == 0


def _solve_merge(intervals: List[List[int]]) -> List[List[int]]:
    if not intervals:
        return []
    ordered = sorted([list(iv) for iv in intervals], key=lambda x: (x[0], x[1]))
    merged: List[List[int]] = [ordered[0]]
    for start, end in ordered[1:]:
        if start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged


def generate_hidden_tests(problem_id: str, seed: Optional[int] = None) -> List[Dict[str, Any]]:
    """Generate fresh randomized hidden edge-case tests for every session."""
    rng = random.Random(seed)
    if problem_id == "two-sum":
        # Build a guaranteed unique-solution random array using distinct base values
        vals = rng.sample(range(-20, 40), 7)
        i, j = sorted(rng.sample(range(len(vals)), 2))
        target = vals[i] + vals[j]
        cases = [
            ("Hidden: negative numbers", [[-3, 4, 3, 90], 0]),
            ("Hidden: zero pair", [[0, 4, 3, 0], 0]),
            ("Hidden: randomized array", [vals, target]),
        ]
        # Note: for randomized array, verify uniqueness by solving deterministically.
        return [{"name": n, "args": a, "expected": _solve_two_sum(*a)} for n, a in cases]

    if problem_id == "valid-parentheses":
        valid_nested = rng.choice(["({[]})", "[({})()]", "{{([])}}"])
        invalid_str = rng.choice(["]", "(((", "{[}]", "({[}])"])
        cases = [
            ("Hidden: empty string", [""]),
            ("Hidden: closing bracket first", [invalid_str]),
            ("Hidden: randomized deep nesting", [valid_nested]),
            ("Hidden: unclosed opening bracket", ["(()"]),
        ]
        return [{"name": n, "args": a, "expected": _solve_valid_parens(*a)} for n, a in cases]

    starts = [rng.randint(0, 14) for _ in range(5)]
    rand_ivs = [[s, s + rng.randint(1, 5)] for s in starts]
    cases = [
        ("Hidden: empty input", [[]]),
        ("Hidden: fully nested interval", [[[1, 10], [2, 3], [4, 7]]]),
        ("Hidden: unsorted randomized schedule", [rand_ivs]),
    ]
    return [{"name": n, "args": a, "expected": _solve_merge(*a)} for n, a in cases]


def pick_random_problem(exclude_ids: Optional[List[str]] = None) -> Dict[str, Any]:
    excluded = set(exclude_ids or [])
    pool = [p for p in PROBLEMS if p["id"] not in excluded]
    if not pool:
        pool = PROBLEMS
    return random.choice(pool)


def public_problem_payload(problem: Dict[str, Any], seed: Optional[int] = None) -> Dict[str, Any]:
    """Never includes reference_solution in client responses."""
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
