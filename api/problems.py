"""3 classic interview coding problems with clean original wording:
- Two Sum (Easy — Hash Map)
- Best Time to Buy and Sell Stock (Easy — Greedy / One-Pass)
- Longest Substring Without Repeating Characters (Medium — Sliding Window)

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
        "id": "buy-sell-stock",
        "title": "Best Time to Buy and Sell Stock",
        "track": "Greedy / One-Pass",
        "difficulty": "Easy",
        "estimated_minutes": 5,
        "function_name": "maxProfit",
        "python_function_name": "max_profit",
        "description": (
            "Given an array `prices` where `prices[i]` is the price of a stock on day `i`, "
            "maximize your profit by choosing a single day to buy one stock and a **different later day** "
            "to sell that stock.\n\n"
            "Return the maximum profit achievable. If no profit is possible, return `0`.\n\n"
            "Example 1:\n"
            "  Input: prices = [7, 1, 5, 3, 6, 4]\n"
            "  Output: 5  (buy at 1, sell at 6)\n\n"
            "Example 2:\n"
            "  Input: prices = [7, 6, 4, 3, 1]\n"
            "  Output: 0"
        ),
        "constraints": [
            "0 <= prices.length <= 10,000",
            "You must buy before you sell",
            "Target O(n) time and O(1) extra space",
        ],
        "locked_headers": {
            "javascript": "function maxProfit(prices) {",
            "typescript": "function maxProfit(prices: number[]): number {",
            "python": "def max_profit(prices):",
        },
        "locked_footers": {
            "javascript": "}",
            "typescript": "}",
            "python": "",
        },
        "editable_starters": {
            "javascript": "  // Write your code below (return maximum achievable profit)\n  ",
            "typescript": "  // Write your code below (return maximum achievable profit)\n  ",
            "python": "    # Write your code below (return maximum achievable profit)\n    ",
        },
        "reference_solution": """def max_profit(prices):
    min_price = float("inf")
    best = 0
    for price in prices:
        if price < min_price:
            min_price = price
        elif price - min_price > best:
            best = price - min_price
    return best
# Time: O(n) single pass; Space: O(1).
# Tracks the lowest price seen so far and compares each day's potential sell profit against best.""",
        "public_tests": [
            {
                "name": "Example 1: [7, 1, 5, 3, 6, 4]",
                "args": [[7, 1, 5, 3, 6, 4]],
                "expected": 5,
            },
            {
                "name": "Example 2: decreasing prices",
                "args": [[7, 6, 4, 3, 1]],
                "expected": 0,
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
        "id": "longest-substring",
        "title": "Longest Substring Without Repeating Characters",
        "track": "Sliding Window",
        "difficulty": "Medium",
        "estimated_minutes": 6,
        "function_name": "lengthOfLongestSubstring",
        "python_function_name": "length_of_longest_substring",
        "description": (
            "Given a string `s`, return the **length** of the longest contiguous substring "
            "that contains no duplicate characters.\n\n"
            "Example 1:\n"
            "  Input: s = 'abcabcbb'\n"
            "  Output: 3  ('abc')\n\n"
            "Example 2:\n"
            "  Input: s = 'bbbbb'\n"
            "  Output: 1  ('b')\n\n"
            "Example 3:\n"
            "  Input: s = 'pwwkew'\n"
            "  Output: 3  ('wke')"
        ),
        "constraints": [
            "0 <= s.length <= 10,000",
            "Empty string '' returns 0",
            "Target O(n) time using a sliding window and last-seen index map",
        ],
        "locked_headers": {
            "javascript": "function lengthOfLongestSubstring(s) {",
            "typescript": "function lengthOfLongestSubstring(s: string): number {",
            "python": "def length_of_longest_substring(s):",
        },
        "locked_footers": {
            "javascript": "}",
            "typescript": "}",
            "python": "",
        },
        "editable_starters": {
            "javascript": "  // Write your code below (return length of longest unique substring)\n  ",
            "typescript": "  // Write your code below (return length of longest unique substring)\n  ",
            "python": "    # Write your code below (return length of longest unique substring)\n    ",
        },
        "reference_solution": """def length_of_longest_substring(s):
    last_seen = {}
    left = 0
    best = 0
    for right, ch in enumerate(s):
        if ch in last_seen and last_seen[ch] >= left:
            left = last_seen[ch] + 1
        last_seen[ch] = right
        best = max(best, right - left + 1)
    return best
# Time: O(n); Space: O(min(n, alphabet)).
# Crucial check: last_seen[ch] >= left prevents moving the left pointer backwards on stale duplicates (e.g., 'abba').""",
        "public_tests": [
            {
                "name": "Example 1: abcabcbb",
                "args": ["abcabcbb"],
                "expected": 3,
            },
            {
                "name": "Example 2: bbbbb",
                "args": ["bbbbb"],
                "expected": 1,
            },
            {
                "name": "Example 3: pwwkew",
                "args": ["pwwkew"],
                "expected": 3,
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


def _solve_max_profit(prices: List[int]) -> int:
    min_price = float("inf")
    best = 0
    for price in prices:
        if price < min_price:
            min_price = price
        elif price - min_price > best:
            best = int(price - min_price)
    return best


def _solve_longest_substring(s: str) -> int:
    last_seen: Dict[str, int] = {}
    left = 0
    best = 0
    for right, ch in enumerate(s):
        if ch in last_seen and last_seen[ch] >= left:
            left = last_seen[ch] + 1
        last_seen[ch] = right
        best = max(best, right - left + 1)
    return best


def generate_hidden_tests(problem_id: str, seed: Optional[int] = None) -> List[Dict[str, Any]]:
    """Generate fresh randomized hidden edge-case tests for every session."""
    rng = random.Random(seed)
    if problem_id == "two-sum":
        vals = rng.sample(range(-20, 40), 7)
        i, j = sorted(rng.sample(range(len(vals)), 2))
        target = vals[i] + vals[j]
        cases = [
            ("Hidden: negative numbers", [[-3, 4, 3, 90], 0]),
            ("Hidden: zero pair", [[0, 4, 3, 0], 0]),
            ("Hidden: randomized array", [vals, target]),
        ]
        return [{"name": n, "args": a, "expected": _solve_two_sum(*a)} for n, a in cases]

    if problem_id == "buy-sell-stock":
        rand_prices = [rng.randint(1, 30) for _ in range(8)]
        cases = [
            ("Hidden: empty input", [[]]),
            ("Hidden: single day", [[10]]),
            ("Hidden: profit after late dip", [[5, 8, 1, 10, 2]]),
            ("Hidden: randomized price series", [rand_prices]),
        ]
        return [{"name": n, "args": a, "expected": _solve_max_profit(*a)} for n, a in cases]

    alphabet = "abcdef"
    rand_str = "".join(rng.choice(alphabet) for _ in range(12))
    cases = [
        ("Hidden: empty string", [""]),
        ("Hidden: stale duplicate ('abba')", ["abba"]),
        ("Hidden: all unique chars", ["abcdef"]),
        ("Hidden: randomized string", [rand_str]),
    ]
    return [{"name": n, "args": a, "expected": _solve_longest_substring(*a)} for n, a in cases]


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
