"""Public GitHub PR fetcher and custom Proof-of-Work defense generator.

Supports:
1. Any public GitHub PR URL (zero OAuth/API key required, capped to ~200 diff lines).
2. Any private/sanitized code snippet pasted directly in any language (Python, JS, TS, Java, Go, C++, etc.).

Never executes arbitrary untrusted repository code; instead verifies the candidate's
understanding of their exact lines with 30s Single MCQ + 30s Multi-Select MCQ + 60s Text Defense.
"""

from __future__ import annotations

import json
import re
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

import gemini_client

_PR_URL_RE = re.compile(
    r"github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)/pull/(\d+)", re.IGNORECASE
)
_MAX_DIFF_LINES = 200
_MAX_SNIPPET_CHARS = 8000


def parse_github_pr_url(url: str) -> Optional[Tuple[str, str, int]]:
    match = _PR_URL_RE.search((url or "").strip())
    if not match:
        return None
    owner, repo, pr_num = match.group(1), match.group(2), int(match.group(3))
    if repo.endswith(".git"):
        repo = repo[:-4]
    return owner, repo, pr_num


def _detect_language(filename: str) -> str:
    lower = (filename or "").lower()
    if lower.endswith(".py"):
        return "python"
    if lower.endswith((".ts", ".tsx")):
        return "typescript"
    if lower.endswith((".js", ".jsx", ".mjs")):
        return "javascript"
    if lower.endswith(".go"):
        return "go"
    if lower.endswith(".java"):
        return "java"
    if lower.endswith((".cpp", ".cc", ".cxx", ".hpp", ".h")):
        return "cpp"
    if lower.endswith(".rs"):
        return "rust"
    return "code"


def fetch_github_pr(url: str) -> Dict[str, Any]:
    """Fetch changed files & capped diff from GitHub's public REST API."""
    parsed = parse_github_pr_url(url)
    if not parsed:
        raise ValueError(
            "Invalid GitHub PR URL. Expected format: https://github.com/owner/repo/pull/123"
        )
    owner, repo, pr_num = parsed
    api_url = f"https://api.github.com/repos/{owner}/{repo}/pulls/{pr_num}/files?per_page=10"
    meta_url = f"https://api.github.com/repos/{owner}/{repo}/pulls/{pr_num}"
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "SkillPulse-ProofOfWork/1.0",
    }

    try:
        req_meta = urllib.request.Request(meta_url, headers=headers)
        with urllib.request.urlopen(req_meta, timeout=10) as resp:
            meta = json.loads(resp.read().decode("utf-8"))
        req_files = urllib.request.Request(api_url, headers=headers)
        with urllib.request.urlopen(req_files, timeout=10) as resp:
            files = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            raise ValueError(
                "PR not found or repository is private. Paste a sanitized snippet instead."
            )
        if exc.code in (403, 429):
            raise ValueError(
                "GitHub public API rate limit reached. Paste the code snippet directly instead."
            )
        raise ValueError(f"GitHub API returned HTTP {exc.code}.")
    except Exception as exc:
        raise ValueError(f"Could not reach GitHub: {exc}")

    diff_chunks: List[str] = []
    file_names: List[str] = []
    total_lines = 0
    detected_lang = "code"

    for f in files or []:
        fname = str(f.get("filename", ""))
        patch = str(f.get("patch", "") or "")
        if not patch:
            continue
        file_names.append(fname)
        if detected_lang == "code":
            detected_lang = _detect_language(fname)
        header = f"--- {fname} ({f.get('status', 'modified')}) ---"
        patch_lines = patch.splitlines()
        remaining = _MAX_DIFF_LINES - total_lines
        if remaining <= 0:
            break
        slice_lines = patch_lines[:remaining]
        diff_chunks.append(header + "\n" + "\n".join(slice_lines))
        total_lines += len(slice_lines)

    if not diff_chunks:
        raise ValueError("No text diffs found in this PR (may contain binary files only).")

    return {
        "title": str(meta.get("title") or f"{owner}/{repo} #{pr_num}")[:120],
        "repo": f"{owner}/{repo}",
        "pr_number": pr_num,
        "url": f"https://github.com/{owner}/{repo}/pull/{pr_num}",
        "language": detected_lang,
        "files": file_names[:6],
        "line_count": total_lines,
        "truncated": total_lines >= _MAX_DIFF_LINES,
        "code": "\n\n".join(diff_chunks)[:_MAX_SNIPPET_CHARS],
    }


def _fallback_custom_defense(title: str, code: str) -> Dict[str, Any]:
    lines = [l for l in (code or "").splitlines() if l.strip()]
    total_lines = max(1, len((code or "").splitlines()))
    mid_end = min(total_lines, 10)
    has_loop = any(k in code for k in ("for ", "while ", ".map(", ".filter(", ".forEach("))
    has_branch = any(k in code for k in ("if ", "if(", "else", "switch", "try"))
    return {
        "source": "deterministic-fallback",
        "model": "rule-based",
        "questions": [
            {
                "id": "q1",
                "type": "single_mcq",
                "concept": "Core Logic (MCQ)",
                "time_limit_sec": 30,
                "line_start": 1,
                "line_end": mid_end,
                "question": f"What is the primary purpose of the logic in '{title}'?",
                "options": [
                    "Transforms input data or enforces a specific business rule/validation",
                    "Only prints debug messages with no logic or return effect",
                    "Deletes the entire database table unconditionally",
                    "Installs third-party packages at runtime",
                ],
                "correct_indices": [0],
                "explanation": "The submitted code implements functional logic rather than pure debug/install code.",
            },
            {
                "id": "q2",
                "type": "multi_mcq",
                "concept": "Edge Cases & Complexity (Multi-Select)",
                "time_limit_sec": 30,
                "line_start": 1,
                "line_end": min(total_lines, 16),
                "question": "Which statements accurately reflect the submitted snippet? (Select ALL that apply)",
                "options": [
                    f"Contains {len(lines)} non-empty line(s) of code/diff",
                    "Contains conditional branching (if/else/try)" if has_branch else "Contains sequential statements",
                    "Contains iteration/looping logic" if has_loop else "Runs in constant-step straight-line code",
                    "Contains hardcoded plaintext AWS root secret keys",
                ],
                "correct_indices": [0, 1, 2],
                "explanation": "Options 1–3 directly reflect the structure of the submitted snippet.",
            },
            {
                "id": "q3",
                "type": "text",
                "concept": "Code Ownership (Text)",
                "time_limit_sec": 60,
                "line_start": 1,
                "line_end": mid_end,
                "question": f"In 1–2 sentences, explain why you wrote lines 1–{mid_end} of '{title}' this way and mention one edge case it handles (or misses).",
                "what_to_listen_for": "Accurate reference to actual variable names, control flow, and a concrete edge case.",
            },
        ],
    }


def generate_code_defense_plan(
    title: str,
    code: str,
    language: str = "code",
    cues: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Generate a tailored 30s Single MCQ + 30s Multi-Select MCQ + 60s Text Defense for ANY PR/snippet."""
    safe_code = (code or "")[:_MAX_SNIPPET_CHARS]
    api_key = gemini_client._get_api_key()
    if not api_key or len(safe_code.strip()) < 15:
        return _fallback_custom_defense(title, safe_code)

    numbered = gemini_client._numbered_code(safe_code)
    total_lines = max(1, len(safe_code.splitlines()))
    prompt = f"""You are a senior engineer verifying whether a candidate actually wrote and understands this code/PR diff.

Title: {title}
Language: {language}
Code / Diff (numbered lines):
{numbered}

Generate EXACTLY 3 targeted questions strictly grounded in the code/diff above:
1. q1 (single_mcq, 30s): One specific question about what changed, why a line exists, or a bug/edge trap. Exactly 4 plausible options, exactly 1 correct index.
2. q2 (multi_mcq, 30s): One multi-select question ("Select ALL that apply") about edge cases, complexity, or true properties of this exact code. Exactly 4 options, 2 or 3 correct indices.
3. q3 (text, 60s): One concise ownership question asking why they made a specific choice referencing actual line numbers/variable names.

Return ONLY valid JSON:
{{
  "questions": [
    {{
      "id": "q1",
      "type": "single_mcq",
      "concept": "Core Logic (MCQ)",
      "time_limit_sec": 30,
      "line_start": 1,
      "line_end": {min(total_lines, 12)},
      "question": "...",
      "options": ["A", "B", "C", "D"],
      "correct_indices": [0],
      "explanation": "1 concise sentence"
    }},
    {{
      "id": "q2",
      "type": "multi_mcq",
      "concept": "Edge Cases & Complexity (Multi-Select)",
      "time_limit_sec": 30,
      "line_start": 1,
      "line_end": {min(total_lines, 15)},
      "question": "... (Select ALL that apply)",
      "options": ["A", "B", "C", "D"],
      "correct_indices": [0, 1, 2],
      "explanation": "1 concise sentence"
    }},
    {{
      "id": "q3",
      "type": "text",
      "concept": "Code Ownership (Text)",
      "time_limit_sec": 60,
      "line_start": 1,
      "line_end": {min(total_lines, 12)},
      "question": "...",
      "what_to_listen_for": "..."
    }}
  ]
}}"""

    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        for model in gemini_client.TEXT_MODELS:
            try:
                resp = client.models.generate_content(model=model, contents=prompt)
                parsed = gemini_client._extract_json(getattr(resp, "text", "") or "")
                qs = parsed.get("questions") if parsed else None
                if (
                    isinstance(qs, list)
                    and len(qs) == 3
                    and qs[0].get("type") == "single_mcq"
                    and qs[1].get("type") == "multi_mcq"
                    and qs[2].get("type") == "text"
                    and len(qs[0].get("options") or []) == 4
                    and len(qs[1].get("options") or []) == 4
                ):
                    return {"source": "gemini", "model": model, "questions": qs}
            except Exception:
                continue
    except Exception:
        pass

    return _fallback_custom_defense(title, safe_code)
