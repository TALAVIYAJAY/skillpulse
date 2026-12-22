"""3 rock-solid practical coding challenges with:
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
        "id": "rate-limiter",
        "title": "Sliding-Window Rate Limiter",
        "track": "Backend Logic",
        "difficulty": "Medium",
        "estimated_minutes": 6,
        "function_name": "filterAllowedRequests",
        "python_function_name": "filter_allowed_requests",
        "description": (
            "Given an array of request timestamps (ms, not guaranteed sorted), "
            "a maximum count `limit`, and a rolling window `windowMs`, return "
            "an array of booleans indicating whether each request in its **original order** is allowed.\n\n"
            "A request at time `t` is allowed if strictly fewer than `limit` previously accepted "
            "requests occurred within the inclusive interval `[t - windowMs, t]`."
        ),
        "constraints": [
            "0 <= timestamps.length <= 2000",
            "limit >= 1, windowMs >= 0",
            "Process chronologically; return decisions aligned with original input indices",
        ],
        "locked_headers": {
            "javascript": "function filterAllowedRequests(timestamps, limit, windowMs) {",
            "typescript": "function filterAllowedRequests(timestamps: number[], limit: number, windowMs: number): boolean[] {",
            "python": "def filter_allowed_requests(timestamps, limit, window_ms):",
        },
        "locked_footers": {
            "javascript": "}",
            "typescript": "}",
            "python": "",
        },
        "editable_starters": {
            "javascript": "  // Write your code below (return boolean[] matching original index order)\n  ",
            "typescript": "  // Write your code below (return boolean[] matching original index order)\n  ",
            "python": "    # Write your code below (return list[bool] matching original index order)\n    ",
        },
        "reference_solution": """def filter_allowed_requests(timestamps, limit, window_ms):
    indexed = sorted(enumerate(timestamps), key=lambda pair: (pair[1], pair[0]))
    accepted = []
    out = [False] * len(timestamps)
    head = 0
    for idx, ts in indexed:
        while head < len(accepted) and accepted[head] < ts - window_ms:
            head += 1
        if len(accepted) - head < limit:
            accepted.append(ts)
            out[idx] = True
    return out
# Time: O(n log n) due to sorting; Space: O(n) for indexed/accepted/output.
# Uses a moving head pointer instead of pop(0)/shift() so eviction is O(1) amortized.""",
        "public_tests": [
            {
                "name": "Basic rolling window",
                "args": [[0, 100, 200, 1100], 2, 1000],
                "expected": [True, True, False, True],
            },
            {
                "name": "Empty input",
                "args": [[], 3, 500],
                "expected": [],
            },
            {
                "name": "Unsorted timestamps",
                "args": [[200, 0, 100], 2, 500],
                "expected": [False, True, True],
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
        "id": "ttl-cache-ops",
        "title": "TTL Cache Operation Replay",
        "track": "Backend Logic",
        "difficulty": "Medium",
        "estimated_minutes": 6,
        "function_name": "runTtlCache",
        "python_function_name": "run_ttl_cache",
        "description": (
            "Simulate a key-value cache with per-key expiry (Time To Live). "
            "Each operation in `ops` is one of:\n"
            "- `{ type: 'set', key, value, time, ttl }` — stores `value` expiring at `time + ttl`\n"
            "- `{ type: 'get', key, time }` — appends the value if present and `time < expiresAt`, else `null`/`None`\n\n"
            "Return a list containing the results of all `'get'` operations in order."
        ),
        "constraints": [
            "A key is expired when current time >= expiresAt",
            "Overwriting a key replaces both value and expiry time",
            "If ttl <= 0, the key is immediately expired (delete any old entry)",
        ],
        "locked_headers": {
            "javascript": "function runTtlCache(ops) {",
            "typescript": "function runTtlCache(ops: Array<{ type: string; key: string; value?: unknown; time: number; ttl?: number }>): unknown[] {",
            "python": "def run_ttl_cache(ops):",
        },
        "locked_footers": {
            "javascript": "}",
            "typescript": "}",
            "python": "",
        },
        "editable_starters": {
            "javascript": "  // Write your code below (return array of results for each 'get' op)\n  const store = new Map();\n  const results = [];\n  ",
            "typescript": "  // Write your code below (return array of results for each 'get' op)\n  const store = new Map<string, { value: unknown; exp: number }>();\n  const results: unknown[] = [];\n  ",
            "python": "    # Write your code below (return list of results for each 'get' op)\n    store = {}\n    results = []\n    ",
        },
        "reference_solution": """def run_ttl_cache(ops):
    store = {}
    results = []
    for op in ops:
        t = op["time"]
        k = op["key"]
        if op["type"] == "set":
            ttl = op.get("ttl", 0)
            if ttl <= 0:
                store.pop(k, None)
            else:
                store[k] = (op["value"], t + ttl)
        elif op["type"] == "get":
            item = store.get(k)
            if item is not None and t < item[1]:
                results.append(item[0])
            else:
                store.pop(k, None)
                results.append(None)
    return results
# Time: O(n) for n ops; Space: O(k) for live keys.
# Lazily evicts expired keys on get; deletes immediately if ttl <= 0.""",
        "public_tests": [
            {
                "name": "Set, hit, and expire",
                "args": [
                    [
                        {"type": "set", "key": "a", "value": 1, "time": 0, "ttl": 10},
                        {"type": "get", "key": "a", "time": 5},
                        {"type": "get", "key": "a", "time": 10},
                    ]
                ],
                "expected": [1, None],
            },
            {
                "name": "Overwrite refreshes TTL",
                "args": [
                    [
                        {"type": "set", "key": "x", "value": "v1", "time": 0, "ttl": 5},
                        {"type": "set", "key": "x", "value": "v2", "time": 4, "ttl": 10},
                        {"type": "get", "key": "x", "time": 8},
                    ]
                ],
                "expected": ["v2"],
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
        "id": "bugfix-pagination",
        "title": "Fix Broken Pagination Helper",
        "track": "Find & Fix the Bug",
        "difficulty": "Easy",
        "estimated_minutes": 5,
        "function_name": "paginate",
        "python_function_name": "paginate",
        "description": (
            "Implement a clean pagination helper returning:\n"
            "`{ data, page, pageSize, totalItems, totalPages, hasNext, hasPrev }`\n\n"
            "- Clamp `page` into `[1, max(1, totalPages)]`\n"
            "- If `pageSize <= 0`, default it to `10`\n"
            "- For an empty `items` list: `totalPages = 0`, `hasNext = false`, `hasPrev = false`"
        ),
        "constraints": [
            "Do not mutate the input `items` list",
            "Use ceiling division for totalPages",
            "Handle page <= 0 and page > totalPages gracefully",
        ],
        "locked_headers": {
            "javascript": "function paginate(items, page, pageSize) {",
            "typescript": "function paginate<T>(items: T[], page: number, pageSize: number) {",
            "python": "def paginate(items, page, page_size):",
        },
        "locked_footers": {
            "javascript": "}",
            "typescript": "}",
            "python": "",
        },
        "editable_starters": {
            "javascript": "  // Write your code below (fix/implement pagination edge cases)\n  ",
            "typescript": "  // Write your code below (fix/implement pagination edge cases)\n  ",
            "python": "    # Write your code below (fix/implement pagination edge cases)\n    ",
        },
        "reference_solution": """def paginate(items, page, page_size):
    size = page_size if page_size > 0 else 10
    total_items = len(items)
    total_pages = (total_items + size - 1) // size if total_items > 0 else 0
    clamped = max(1, min(page, max(1, total_pages)))
    start = (clamped - 1) * size
    return {
        "data": items[start : start + size],
        "page": clamped,
        "pageSize": size,
        "totalItems": total_items,
        "totalPages": total_pages,
        "hasNext": total_pages > 0 and clamped < total_pages,
        "hasPrev": total_pages > 0 and clamped > 1,
    }
# Time: O(pageSize) for slicing; Space: O(pageSize).
# Key fixes: default size <= 0 to 10, ceil totalPages, 1-indexed start offset, clamp page bounds.""",
        "public_tests": [
            {
                "name": "Middle page with remainder",
                "args": [[1, 2, 3, 4, 5], 2, 2],
                "expected": {
                    "data": [3, 4],
                    "page": 2,
                    "pageSize": 2,
                    "totalItems": 5,
                    "totalPages": 3,
                    "hasNext": True,
                    "hasPrev": True,
                },
            },
            {
                "name": "Empty items list",
                "args": [[], 1, 5],
                "expected": {
                    "data": [],
                    "page": 1,
                    "pageSize": 5,
                    "totalItems": 0,
                    "totalPages": 0,
                    "hasNext": False,
                    "hasPrev": False,
                },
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


def _solve_rate_limiter(timestamps: List[int], limit: int, window_ms: int) -> List[bool]:
    indexed = sorted(enumerate(timestamps), key=lambda pair: (pair[1], pair[0]))
    accepted: List[int] = []
    out = [False] * len(timestamps)
    head = 0
    for idx, ts in indexed:
        while head < len(accepted) and accepted[head] < ts - window_ms:
            head += 1
        if len(accepted) - head < limit:
            accepted.append(ts)
            out[idx] = True
    return out


def _solve_ttl_cache(ops: List[Dict[str, Any]]) -> List[Any]:
    store: Dict[str, Any] = {}
    res: List[Any] = []
    for op in ops:
        t = op["time"]
        k = op["key"]
        if op["type"] == "set":
            ttl = op.get("ttl", 0)
            if ttl <= 0:
                store.pop(k, None)
            else:
                store[k] = (op["value"], t + ttl)
        elif op["type"] == "get":
            item = store.get(k)
            if item is not None and t < item[1]:
                res.append(item[0])
            else:
                store.pop(k, None)
                res.append(None)
    return res


def _solve_pagination(items: List[Any], page: int, page_size: int) -> Dict[str, Any]:
    size = page_size if page_size > 0 else 10
    total_items = len(items)
    total_pages = (total_items + size - 1) // size if total_items > 0 else 0
    clamped = max(1, min(page, max(1, total_pages)))
    start = (clamped - 1) * size
    return {
        "data": items[start : start + size],
        "page": clamped,
        "pageSize": size,
        "totalItems": total_items,
        "totalPages": total_pages,
        "hasNext": total_pages > 0 and clamped < total_pages,
        "hasPrev": total_pages > 0 and clamped > 1,
    }


def generate_hidden_tests(problem_id: str, seed: Optional[int] = None) -> List[Dict[str, Any]]:
    """Generate fresh randomized hidden edge-case tests for every session."""
    rng = random.Random(seed)
    if problem_id == "rate-limiter":
        burst = [rng.choice([0, 50, 100, 100, 450, 500, 900, 1000, 1500]) for _ in range(8)]
        limit = rng.randint(2, 3)
        win = rng.choice([400, 500, 1000])
        cases = [
            ("Hidden: inclusive window boundary", [[0, 1000, 1001, 2000], 1, 1000]),
            ("Hidden: identical timestamp burst", [[500, 500, 500, 500], 2, 100]),
            ("Hidden: randomized unsorted traffic", [burst, limit, win]),
        ]
        return [{"name": n, "args": a, "expected": _solve_rate_limiter(*a)} for n, a in cases]

    if problem_id == "ttl-cache-ops":
        ttl = rng.randint(5, 12)
        cases = [
            (
                "Hidden: zero TTL expires immediately",
                [[
                    {"type": "set", "key": "k", "value": 9, "time": 0, "ttl": 0},
                    {"type": "get", "key": "k", "time": 0},
                ]],
            ),
            (
                "Hidden: missing key returns null",
                [[{"type": "get", "key": "missing", "time": 10}]],
            ),
            (
                "Hidden: randomized overwrite sequence",
                [[
                    {"type": "set", "key": "s", "value": "a", "time": 0, "ttl": ttl},
                    {"type": "get", "key": "s", "time": ttl - 1},
                    {"type": "get", "key": "s", "time": ttl},
                    {"type": "set", "key": "s", "value": "b", "time": ttl, "ttl": 3},
                    {"type": "get", "key": "s", "time": ttl + 2},
                ]],
            ),
        ]
        return [{"name": n, "args": a, "expected": _solve_ttl_cache(*a)} for n, a in cases]

    size = rng.randint(2, 4)
    total = rng.randint(6, 11)
    items = list(range(1, total + 1))
    cases = [
        ("Hidden: negative page clamps to 1", [items, -5, size]),
        ("Hidden: page beyond end clamps to last", [items, 99, size]),
        ("Hidden: zero pageSize defaults to 10", [[1, 2, 3], 1, 0]),
    ]
    return [{"name": n, "args": a, "expected": _solve_pagination(*a)} for n, a in cases]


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
