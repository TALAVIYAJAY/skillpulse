"""Curated practical micro-problems with deterministic randomized hidden tests."""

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
        "description": (
            "Given an array of request timestamps (in milliseconds, not guaranteed sorted), "
            "a maximum request count `limit`, and a rolling time window `windowMs`, return "
            "an array of booleans indicating whether each request in the original order is allowed.\n\n"
            "A request at time `t` is allowed if strictly fewer than `limit` previously accepted "
            "requests occurred within the inclusive interval `[t - windowMs, t]`. "
            "Sort internally if needed, but return decisions aligned with the original input indices."
        ),
        "constraints": [
            "0 <= timestamps.length <= 2000",
            "limit >= 1, windowMs >= 0",
            "Process in chronological order; preserve original index in output",
        ],
        "starter_code": """/**
 * @param {number[]} timestamps
 * @param {number} limit
 * @param {number} windowMs
 * @returns {boolean[]}
 */
function filterAllowedRequests(timestamps, limit, windowMs) {
  // Pair each timestamp with its original index, sort chronologically,
  // and track accepted timestamps inside the sliding window.
  
  return timestamps.map(() => true);
}
""",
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
        "description": (
            "Simulate a key-value cache with per-key expiry (Time To Live). "
            "Each operation in `ops` is one of:\n"
            "- `{ type: 'set', key, value, time, ttl }` — stores `value` expiring at `time + ttl`\n"
            "- `{ type: 'get', key, time }` — appends the stored value if present and `time < expiresAt`, otherwise `null`\n\n"
            "Return an array containing the results of all `'get'` operations in order."
        ),
        "constraints": [
            "A key is expired when current time >= expiresAt",
            "Overwriting a key replaces both its value and expiry time",
            "If ttl <= 0, the key is immediately expired",
        ],
        "starter_code": """/**
 * @param {Array<{type: string, key: string, value?: any, time: number, ttl?: number}>} ops
 * @returns {Array<any>}
 */
function runTtlCache(ops) {
  const store = new Map();
  const results = [];

  for (const op of ops) {
    // Handle 'set' and 'get' operations
  }

  return results;
}
""",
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
        "id": "log-dedup",
        "title": "API Error Log Deduplicator",
        "track": "Data & Logs",
        "difficulty": "Easy",
        "estimated_minutes": 5,
        "function_name": "summarizeErrors",
        "description": (
            "Given an array of log strings formatted like `'LEVEL|service|message'` "
            "(case-insensitive level), count occurrences of **ERROR** logs grouped by "
            "`service:message` (trimmed, lowercased message).\n\n"
            "Return an array of `{ key, count }` sorted by `count` descending, then `key` ascending."
        ),
        "constraints": [
            "Ignore malformed lines without 3 pipe-separated parts",
            "Ignore non-ERROR levels (INFO, WARN, DEBUG)",
            "Preserve colons inside the message itself",
        ],
        "starter_code": """/**
 * @param {string[]} logs
 * @returns {Array<{key: string, count: number}>}
 */
function summarizeErrors(logs) {
  const counts = new Map();

  for (const line of logs) {
    // Parse LEVEL|service|message and count ERROR entries
  }

  return [];
}
""",
        "public_tests": [
            {
                "name": "Groups and sorts ERROR logs",
                "args": [
                    [
                        "ERROR|auth|Token expired",
                        "INFO|auth|Login ok",
                        "error|auth| token expired ",
                        "ERROR|billing|Timeout",
                    ]
                ],
                "expected": [
                    {"key": "auth:token expired", "count": 2},
                    {"key": "billing:timeout", "count": 1},
                ],
            },
            {
                "name": "Ignores malformed lines",
                "args": [["bad line", "WARN|api|slow"]],
                "expected": [],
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
        "id": "merge-slots",
        "title": "Merge Overlapping Calendar Slots",
        "track": "Data & Logs",
        "difficulty": "Easy",
        "estimated_minutes": 5,
        "function_name": "mergeIntervals",
        "description": (
            "Given an array of meeting intervals `[start, end]`, merge all overlapping "
            "or directly touching intervals (where `nextStart <= currentEnd`) and return "
            "the merged list sorted by start time.\n\n"
            "Do not mutate the caller's input array."
        ),
        "constraints": [
            "Input may be unsorted or empty",
            "Ignore invalid intervals where start >= end",
            "Touching intervals like [1,3] and [3,5] merge into [1,5]",
        ],
        "starter_code": """/**
 * @param {number[][]} intervals
 * @returns {number[][]}
 */
function mergeIntervals(intervals) {
  // Filter valid intervals, copy before sorting, and merge overlaps
  
  return [];
}
""",
        "public_tests": [
            {
                "name": "Overlapping and touching",
                "args": [[[1, 3], [2, 6], [6, 8], [10, 12]]],
                "expected": [[1, 8], [10, 12]],
            },
            {
                "name": "Unsorted with invalid interval",
                "args": [[[5, 7], [2, 2], [1, 4]]],
                "expected": [[1, 4], [5, 7]],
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
        "estimated_minutes": 4,
        "function_name": "paginate",
        "description": (
            "The starter `paginate(items, page, pageSize)` function below has subtle bugs.\n\n"
            "Fix it so that it returns:\n"
            "`{ data, page, pageSize, totalItems, totalPages, hasNext, hasPrev }`\n"
            "- Clamp `page` to `[1, Math.max(1, totalPages)]`\n"
            "- If `pageSize <= 0`, default it to `10`\n"
            "- `totalPages` for an empty list is `0`, `hasNext` is `false`, `hasPrev` is `false`"
        ),
        "constraints": [
            "Do not mutate `items`",
            "Handle out-of-range page numbers gracefully (0, -2, 999)",
        ],
        "starter_code": """/**
 * @param {any[]} items
 * @param {number} page
 * @param {number} pageSize
 */
function paginate(items, page, pageSize) {
  // Buggy starter implementation — find and fix all edge-case bugs!
  const size = pageSize;
  const totalItems = items.length;
  const totalPages = Math.floor(totalItems / size);
  const start = page * size;
  const data = items.slice(start, start + size);

  return {
    data,
    page,
    pageSize: size,
    totalItems,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
}
""",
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
    {
        "id": "bugfix-rbac",
        "title": "Fix Flawed Permission Checker",
        "track": "Find & Fix the Bug",
        "difficulty": "Medium",
        "estimated_minutes": 5,
        "function_name": "canAccess",
        "description": (
            "Fix the role-based access check `canAccess(user, action, resource)`.\n\n"
            "Rules:\n"
            "1. Missing user or disabled user (`user.active === false`) -> always `false`.\n"
            "2. Explicit `deny` list on `user` overrides **everything** (even `admin`!).\n"
            "3. `admin` role can perform any non-denied action.\n"
            "4. `owner` (when `user.id === resource.ownerId`) can `'read'` and `'write'` (not `'delete'` unless explicitly allowed).\n"
            "5. Otherwise return `true` only if `user.permissions` includes `action` or `'*'`."
        ),
        "constraints": [
            "Handle missing/null user, resource, permissions, or deny arrays safely",
            "Explicit deny must win over admin and wildcard '*'",
        ],
        "starter_code": """/**
 * @param {any} user
 * @param {string} action
 * @param {any} resource
 * @returns {boolean}
 */
function canAccess(user, action, resource) {
  // Buggy starter implementation — review every security rule!
  if (user.role === "admin") return true;
  if (user.permissions && user.permissions.includes(action)) return true;
  if (user.id === resource.ownerId) return true;
  return false;
}
""",
        "public_tests": [
            {
                "name": "Explicit deny beats admin",
                "args": [
                    {"id": "1", "role": "admin", "active": True, "deny": ["delete"], "permissions": ["*"]},
                    "delete",
                    {"ownerId": "2"},
                ],
                "expected": False,
            },
            {
                "name": "Owner can write own resource",
                "args": [
                    {"id": "u1", "role": "member", "active": True, "permissions": []},
                    "write",
                    {"ownerId": "u1"},
                ],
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
        "id": "circular-deps",
        "title": "Circular Dependency Detector",
        "track": "Practical Algorithms",
        "difficulty": "Medium",
        "estimated_minutes": 6,
        "function_name": "hasCycle",
        "description": (
            "Given a build-graph adjacency object `graph` mapping each package name to "
            "an array of packages it depends on, return `true` if there is any circular "
            "dependency (cycle), or `false` if the graph is acyclic.\n\n"
            "Note: A diamond dependency (`A -> B`, `A -> C`, `B -> D`, `C -> D`) is **not** a cycle."
        ),
        "constraints": [
            "A self-loop (`A -> A`) counts as a cycle",
            "Handle dependencies pointing to nodes not listed as top-level keys",
            "Disconnected graphs may contain a cycle in any component",
        ],
        "starter_code": """/**
 * @param {Record<string, string[]>} graph
 * @returns {boolean}
 */
function hasCycle(graph) {
  // Hint: Track unvisited (0), visiting (1), and done (2) states during DFS.
  
  return false;
}
""",
        "public_tests": [
            {
                "name": "Simple cycle",
                "args": [{"a": ["b"], "b": ["c"], "c": ["a"]}],
                "expected": True,
            },
            {
                "name": "Diamond DAG is not a cycle",
                "args": [{"a": ["b", "c"], "b": ["d"], "c": ["d"], "d": []}],
                "expected": False,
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
        "id": "balanced-config",
        "title": "Balanced Config Brackets Validator",
        "track": "Practical Algorithms",
        "difficulty": "Easy",
        "estimated_minutes": 4,
        "function_name": "isBalancedConfig",
        "description": (
            "Validate that a configuration string has properly nested and matched brackets: "
            "`()`, `[]`, and `{}`.\n\n"
            "Ignore all other characters (letters, digits, whitespace, punctuation). "
            "Brackets inside single-quoted or double-quoted strings should also be ignored."
        ),
        "constraints": [
            "Empty string is balanced (true)",
            "Ignore brackets inside '...' or \"...\" string literals",
            "Unclosed string literal is invalid (false)",
        ],
        "starter_code": """/**
 * @param {string} input
 * @returns {boolean}
 */
function isBalancedConfig(input) {
  const stack = [];
  const pairs = { ")": "(", "]": "[", "}": "{" };

  // Walk characters, track active quote state, and match brackets
  
  return stack.length === 0;
}
""",
        "public_tests": [
            {
                "name": "Valid nested with quoted bracket",
                "args": ['{"msg": "hello ) world", "arr": [1, (2)]}'],
                "expected": True,
            },
            {
                "name": "Mismatched nesting",
                "args": ["([)]"],
                "expected": False,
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


def _solve_log_dedup(logs: List[str]) -> List[Dict[str, Any]]:
    counts: Dict[str, int] = {}
    for line in logs:
        parts = line.split("|", 2)
        if len(parts) != 3:
            continue
        level, svc, msg = parts
        if level.strip().upper() != "ERROR":
            continue
        key = f"{svc.strip()}:{msg.strip().lower()}"
        counts[key] = counts.get(key, 0) + 1
    return [
        {"key": k, "count": v}
        for k, v in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    ]


def _solve_merge_intervals(intervals: List[List[int]]) -> List[List[int]]:
    valid = [list(iv) for iv in intervals if len(iv) == 2 and iv[0] < iv[1]]
    if not valid:
        return []
    valid.sort(key=lambda iv: (iv[0], iv[1]))
    merged: List[List[int]] = [valid[0]]
    for start, end in valid[1:]:
        if start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged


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


def _solve_rbac(user: Optional[Dict[str, Any]], action: str, resource: Optional[Dict[str, Any]]) -> bool:
    if not user or user.get("active") is False:
        return False
    deny = user.get("deny") or []
    if action in deny:
        return False
    if user.get("role") == "admin":
        return True
    perms = user.get("permissions") or []
    if resource and user.get("id") is not None and user.get("id") == resource.get("ownerId"):
        if action in ("read", "write"):
            return True
    return action in perms or "*" in perms


def _solve_has_cycle(graph: Dict[str, List[str]]) -> bool:
    state: Dict[str, int] = {}

    def dfs(node: str) -> bool:
        st = state.get(node, 0)
        if st == 1:
            return True
        if st == 2:
            return False
        state[node] = 1
        for nxt in graph.get(node, []):
            if dfs(nxt):
                return True
        state[node] = 2
        return False

    for k in graph.keys():
        if state.get(k, 0) == 0 and dfs(k):
            return True
    return False


def _solve_balanced(text: str) -> bool:
    stack: List[str] = []
    pairs = {")": "(", "]": "[", "}": "{"}
    quote: Optional[str] = None
    for ch in text:
        if quote:
            if ch == quote:
                quote = None
            continue
        if ch in ("'", '"'):
            quote = ch
        elif ch in ("(", "[", "{"):
            stack.append(ch)
        elif ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                return False
    return quote is None and len(stack) == 0


def generate_hidden_tests(problem_id: str, seed: Optional[int] = None) -> List[Dict[str, Any]]:
    """Generate fresh randomized hidden edge-case tests for every session."""
    rng = random.Random(seed)
    if problem_id == "rate-limiter":
        burst = [rng.choice([0, 50, 100, 100, 450, 500, 900, 1000, 1500]) for _ in range(8)]
        limit = rng.randint(2, 3)
        win = rng.choice([400, 500, 1000])
        cases = [
            ("Hidden: boundary inclusive window", [[0, 1000, 1001, 2000], 1, 1000]),
            ("Hidden: identical timestamps burst", [[500, 500, 500, 500], 2, 100]),
            ("Hidden: randomized unsorted traffic", [burst, limit, win]),
        ]
        return [{"name": n, "args": a, "expected": _solve_rate_limiter(*a)} for n, a in cases]

    if problem_id == "ttl-cache-ops":
        ttl = rng.randint(5, 12)
        cases = [
            (
                "Hidden: zero TTL expires immediately",
                [[{"type": "set", "key": "k", "value": 9, "time": 0, "ttl": 0}, {"type": "get", "key": "k", "time": 0}]],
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

    if problem_id == "log-dedup":
        n = rng.randint(2, 4)
        logs = [f"ERROR|api|Timeout: upstream {i % 2}" for i in range(n + 2)] + [
            "error|db|Connection lost",
            "ERROR|db|connection lost",
            "DEBUG|api|ignored",
        ]
        rng.shuffle(logs)
        cases = [
            ("Hidden: preserves colons in message", [["ERROR|pay|Card declined: code 51", "ERROR|pay|card declined: code 51"]]),
            ("Hidden: tie-breaking alphabetical", [["ERROR|b|fail", "ERROR|a|fail"]]),
            ("Hidden: randomized mixed log stream", [logs]),
        ]
        return [{"name": n_, "args": a, "expected": _solve_log_dedup(*a)} for n_, a in cases]

    if problem_id == "merge-slots":
        starts = [rng.randint(0, 15) for _ in range(5)]
        rand_ivs = [[s, s + rng.randint(1, 5)] for s in starts]
        cases = [
            ("Hidden: single interval", [[[4, 9]]]),
            ("Hidden: fully nested intervals", [[[1, 10], [2, 3], [4, 8]]]),
            ("Hidden: randomized schedule", [rand_ivs]),
        ]
        return [{"name": n, "args": a, "expected": _solve_merge_intervals(*a)} for n, a in cases]

    if problem_id == "bugfix-pagination":
        size = rng.randint(2, 4)
        total = rng.randint(6, 11)
        items = list(range(1, total + 1))
        cases = [
            ("Hidden: negative page clamps to 1", [items, -5, size]),
            ("Hidden: page beyond end clamps to last", [items, 99, size]),
            ("Hidden: zero pageSize defaults to 10", [[1, 2, 3], 1, 0]),
        ]
        return [{"name": n, "args": a, "expected": _solve_pagination(*a)} for n, a in cases]

    if problem_id == "bugfix-rbac":
        cases = [
            ("Hidden: disabled admin denied", [{"id": "1", "role": "admin", "active": False}, "read", {"ownerId": "2"}]),
            ("Hidden: owner cannot delete by default", [{"id": "u1", "role": "member", "active": True, "permissions": []}, "delete", {"ownerId": "u1"}]),
            ("Hidden: null user handled safely", [None, "read", {"ownerId": "u1"}]),
            ("Hidden: explicit deny overrides wildcard", [{"id": "u2", "role": "member", "active": True, "permissions": ["*"], "deny": ["export"]}, "export", {"ownerId": "u3"}]),
        ]
        return [{"name": n, "args": a, "expected": _solve_rbac(*a)} for n, a in cases]

    if problem_id == "circular-deps":
        cases = [
            ("Hidden: self-dependency cycle", [{"core": ["core"]}]),
            ("Hidden: disconnected cycle component", [{"a": ["b"], "b": [], "x": ["y"], "y": ["x"]}]),
            ("Hidden: external leaf dependency", [{"app": ["react", "utils"], "utils": []}]),
        ]
        return [{"name": n, "args": a, "expected": _solve_has_cycle(*a)} for n, a in cases]

    # balanced-config
    cases = [
        ("Hidden: unclosed string quote", ['{"a": "unclosed}']),
        ("Hidden: empty string", [""]),
        ("Hidden: extra closing bracket", ["{[()]}}"]),
        ("Hidden: single-quoted ignored brackets", ["let x = '([{' ; return (x);"]),
    ]
    return [{"name": n, "args": a, "expected": _solve_balanced(*a)} for n, a in cases]


def pick_random_problem(exclude_ids: Optional[List[str]] = None) -> Dict[str, Any]:
    excluded = set(exclude_ids or [])
    pool = [p for p in PROBLEMS if p["id"] not in excluded]
    if not pool:
        pool = PROBLEMS
    return random.choice(pool)


_MULTI_LANG_TEMPLATES: Dict[str, Dict[str, str]] = {
    "rate-limiter": {
        "ts": """function filterAllowedRequests(
  timestamps: number[],
  limit: number,
  windowMs: number
): boolean[] {
  // Pair each timestamp with its original index, sort chronologically,
  // and track accepted timestamps inside the sliding window.
  return timestamps.map(() => true);
}
""",
        "python": """def filter_allowed_requests(timestamps, limit, window_ms):
    # Pair each timestamp with its original index, sort chronologically,
    # and track accepted timestamps inside the sliding window.
    return [True for _ in timestamps]
""",
        "python_fn": "filter_allowed_requests",
    },
    "ttl-cache-ops": {
        "ts": """type CacheOp = { type: string; key: string; value?: unknown; time: number; ttl?: number };

function runTtlCache(ops: CacheOp[]): unknown[] {
  const store = new Map<string, { value: unknown; expiresAt: number }>();
  const results: unknown[] = [];

  for (const op of ops) {
    // Handle 'set' and 'get' operations
  }
  return results;
}
""",
        "python": """def run_ttl_cache(ops):
    store = {}
    results = []

    for op in ops:
        # Handle 'set' and 'get' operations
        pass

    return results
""",
        "python_fn": "run_ttl_cache",
    },
    "log-dedup": {
        "ts": """function summarizeErrors(logs: string[]): Array<{ key: string; count: number }> {
  const counts = new Map<string, number>();

  for (const line of logs) {
    // Parse LEVEL|service|message and count ERROR entries
  }
  return [];
}
""",
        "python": """def summarize_errors(logs):
    counts = {}

    for line in logs:
        # Parse LEVEL|service|message and count ERROR entries
        pass

    return []
""",
        "python_fn": "summarize_errors",
    },
    "merge-slots": {
        "ts": """function mergeIntervals(intervals: number[][]): number[][] {
  // Filter valid intervals, copy before sorting, and merge overlaps
  return [];
}
""",
        "python": """def merge_intervals(intervals):
    # Filter valid intervals, copy before sorting, and merge overlaps
    return []
""",
        "python_fn": "merge_intervals",
    },
    "bugfix-pagination": {
        "ts": """function paginate<T>(items: T[], page: number, pageSize: number) {
  // Buggy starter implementation — find and fix all edge-case bugs!
  const size = pageSize;
  const totalItems = items.length;
  const totalPages = Math.floor(totalItems / size);
  const start = page * size;
  const data = items.slice(start, start + size);

  return { data, page, pageSize: size, totalItems, totalPages, hasNext: page < totalPages, hasPrev: page > 1 };
}
""",
        "python": """def paginate(items, page, page_size):
    # Buggy starter implementation — find and fix all edge-case bugs!
    size = page_size
    total_items = len(items)
    total_pages = total_items // size if size else 0
    start = page * size
    data = items[start:start + size]

    return {
        "data": data,
        "page": page,
        "pageSize": size,
        "totalItems": total_items,
        "totalPages": total_pages,
        "hasNext": page < total_pages,
        "hasPrev": page > 1,
    }
""",
        "python_fn": "paginate",
    },
    "bugfix-rbac": {
        "ts": """function canAccess(user: any, action: string, resource: any): boolean {
  // Buggy starter implementation — review every security rule!
  if (user.role === "admin") return true;
  if (user.permissions && user.permissions.includes(action)) return true;
  if (user.id === resource.ownerId) return true;
  return false;
}
""",
        "python": """def can_access(user, action, resource):
    # Buggy starter implementation — review every security rule!
    if user.get("role") == "admin":
        return True
    if action in (user.get("permissions") or []):
        return True
    if user.get("id") == resource.get("ownerId"):
        return True
    return False
""",
        "python_fn": "can_access",
    },
    "circular-deps": {
        "ts": """function hasCycle(graph: Record<string, string[]>): boolean {
  // Hint: Track unvisited (0), visiting (1), and done (2) states during DFS.
  return false;
}
""",
        "python": """def has_cycle(graph):
    # Hint: Track unvisited (0), visiting (1), and done (2) states during DFS.
    return False
""",
        "python_fn": "has_cycle",
    },
    "balanced-config": {
        "ts": """function isBalancedConfig(input: string): boolean {
  const stack: string[] = [];
  const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };

  // Walk characters, track active quote state, and match brackets
  return stack.length === 0;
}
""",
        "python": """def is_balanced_config(text):
    stack = []
    pairs = {")": "(", "]": "[", "}": "{"}

    # Walk characters, track active quote state, and match brackets
    return len(stack) == 0
""",
        "python_fn": "is_balanced_config",
    },
}


def public_problem_payload(problem: Dict[str, Any], seed: Optional[int] = None) -> Dict[str, Any]:
    hidden = generate_hidden_tests(problem["id"], seed=seed)
    lang_tpl = _MULTI_LANG_TEMPLATES.get(problem["id"], {})
    return {
        "id": problem["id"],
        "title": problem["title"],
        "track": problem["track"],
        "difficulty": problem["difficulty"],
        "estimated_minutes": problem["estimated_minutes"],
        "function_name": problem["function_name"],
        "python_function_name": lang_tpl.get("python_fn", problem["function_name"]),
        "description": problem["description"],
        "constraints": problem["constraints"],
        "starter_code": problem["starter_code"],
        "starter_codes": {
            "javascript": problem["starter_code"],
            "typescript": lang_tpl.get("ts", problem["starter_code"]),
            "python": lang_tpl.get("python", problem["starter_code"]),
        },
        "public_tests": problem["public_tests"],
        "hidden_tests": hidden,
        "hidden_test_count": len(hidden),
        "concepts": problem["concepts"],
    }
