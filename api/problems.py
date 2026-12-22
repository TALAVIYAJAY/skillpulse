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
            "Core Logic (MCQ)",
            "Edge Cases (Multi-Select)",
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
                "question": "In the optimal O(n) Two Sum solution, why do we check `target - num` in the hash map BEFORE inserting `num`?",
                "options": [
                    "To prevent using the same element twice (e.g., nums = [3, 2, 4], target = 6)",
                    "To keep the array sorted in ascending order",
                    "Because JavaScript Maps cannot overwrite existing keys",
                    "To reduce space complexity from O(n) to O(1)",
                ],
                "correct_indices": [0],
                "explanation": "Checking before inserting avoids pairing an element with itself while still handling duplicates like [3, 3].",
            },
            {
                "id": "q2",
                "type": "multi_mcq",
                "concept": "Edge Cases (Multi-Select)",
                "time_limit_sec": 30,
                "line_start": 1,
                "line_end": 10,
                "question": "Which statements are TRUE about the optimal single-pass Two Sum implementation? (Select all that apply)",
                "options": [
                    "Time complexity is O(n) with O(n) extra space",
                    "It works correctly with negative numbers and zeros",
                    "It handles duplicate values such as [3, 3] with target 6",
                    "It modifies the input array `nums` in place",
                ],
                "correct_indices": [0, 1, 2],
                "explanation": "Single-pass hash map is O(n) time/space, handles negatives/zeros/duplicates, and does not mutate nums.",
            },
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
            "Core Logic (MCQ)",
            "Edge Cases (Multi-Select)",
            "Code Ownership (Text)",
        ],
        "defense_mcqs": [
            {
                "id": "q1",
                "type": "single_mcq",
                "concept": "Core Logic (MCQ)",
                "time_limit_sec": 30,
                "line_start": 1,
                "line_end": 9,
                "question": "What are the optimal time and space complexities for Best Time to Buy and Sell Stock?",
                "options": [
                    "O(n) time and O(1) extra space",
                    "O(n log n) time and O(n) extra space",
                    "O(n^2) time and O(1) extra space",
                    "O(1) time and O(n) extra space",
                ],
                "correct_indices": [0],
                "explanation": "One pass tracking only `min_price` and `best` achieves O(n) time and O(1) extra space.",
            },
            {
                "id": "q2",
                "type": "multi_mcq",
                "concept": "Edge Cases (Multi-Select)",
                "time_limit_sec": 30,
                "line_start": 1,
                "line_end": 10,
                "question": "Which edge cases correctly return `0` profit? (Select all that apply)",
                "options": [
                    "Strictly decreasing prices like [7, 6, 4, 3, 1]",
                    "An empty prices array []",
                    "A single-day array like [10]",
                    "Prices [2, 8, 1] where selling occurs after buying",
                ],
                "correct_indices": [0, 1, 2],
                "explanation": "Decreasing, empty, and single-day inputs have no profitable buy->sell pair; [2, 8, 1] yields 6.",
            },
        ],
    },
    {
        "id": "contains-duplicate",
        "title": "Contains Duplicate",
        "track": "Hash Set",
        "difficulty": "Easy",
        "estimated_minutes": 2,
        "function_name": "containsDuplicate",
        "python_function_name": "contains_duplicate",
        "description": (
            "Given an integer array `nums`, return `true` if any value appears "
            "**at least twice** in the array, and return `false` if every element is distinct.\n\n"
            "Example 1:\n"
            "  Input: nums = [1, 2, 3, 1]\n"
            "  Output: true\n\n"
            "Example 2:\n"
            "  Input: nums = [1, 2, 3, 4]\n"
            "  Output: false"
        ),
        "constraints": [
            "0 <= nums.length <= 10,000",
            "Values may be negative or zero",
            "Target O(n) time using a Set",
        ],
        "locked_headers": {
            "javascript": "function containsDuplicate(nums) {",
            "typescript": "function containsDuplicate(nums: number[]): boolean {",
            "python": "def contains_duplicate(nums):",
        },
        "locked_footers": {
            "javascript": "}",
            "typescript": "}",
            "python": "",
        },
        "editable_starters": {
            "javascript": "  // Write your code below (return true if duplicate exists, else false)\n  ",
            "typescript": "  // Write your code below (return true if duplicate exists, else false)\n  ",
            "python": "    # Write your code below (return True if duplicate exists, else False)\n    ",
        },
        "reference_solution": """def contains_duplicate(nums):
    seen = set()
    for n in nums:
        if n in seen:
            return True
        seen.add(n)
    return False
# Time: O(n); Space: O(n). One-line alternative: return len(nums) != len(set(nums)).""",
        "public_tests": [
            {
                "name": "Example 1: [1, 2, 3, 1]",
                "args": [[1, 2, 3, 1]],
                "expected": True,
            },
            {
                "name": "Example 2: [1, 2, 3, 4]",
                "args": [[1, 2, 3, 4]],
                "expected": False,
            },
        ],
        "concepts": [
            "Core Logic (MCQ)",
            "Edge Cases (Multi-Select)",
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
                "question": "Why is using a Set better than nested loops for Contains Duplicate?",
                "options": [
                    "Average lookup is O(1), reducing overall time from O(n^2) to O(n)",
                    "A Set uses less memory than two loop variables",
                    "Sets automatically sort the numbers ascending",
                    "Nested loops cannot detect negative duplicates",
                ],
                "correct_indices": [0],
                "explanation": "Hash Set lookup is O(1) on average, giving O(n) total time instead of O(n^2).",
            },
            {
                "id": "q2",
                "type": "multi_mcq",
                "concept": "Edge Cases (Multi-Select)",
                "time_limit_sec": 30,
                "line_start": 1,
                "line_end": 8,
                "question": "Which statements are TRUE about the Set-based Contains Duplicate solution? (Select all that apply)",
                "options": [
                    "It returns early as soon as the first duplicate is found (when looping)",
                    "Empty arrays and single-element arrays both return false",
                    "It uses O(n) worst-case extra space when all elements are unique",
                    "It mutates the input array `nums`",
                ],
                "correct_indices": [0, 1, 2],
                "explanation": "Looping with a Set can early-exit on duplicates, handles [] and [x] -> false, uses O(n) space, and leaves nums untouched.",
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


def _solve_max_profit(prices: List[int]) -> int:
    min_price = float("inf")
    best = 0
    for price in prices:
        if price < min_price:
            min_price = price
        elif price - min_price > best:
            best = int(price - min_price)
    return best


def _solve_contains_duplicate(nums: List[int]) -> bool:
    return len(nums) != len(set(nums))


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

    rand_nums = [rng.randint(-5, 8) for _ in range(7)]
    cases = [
        ("Hidden: empty array", [[]]),
        ("Hidden: single element", [[42]]),
        ("Hidden: negative duplicate", [[-1, 5, 3, -1]]),
        ("Hidden: randomized array", [rand_nums]),
    ]
    return [{"name": n, "args": a, "expected": _solve_contains_duplicate(*a)} for n, a in cases]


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
