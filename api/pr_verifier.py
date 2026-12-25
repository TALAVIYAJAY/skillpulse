"""Public GitHub PR fetcher and camera-free, MCQ-free PR Ownership Walkthrough generator.

Distinct from /assess (which is live proctored coding + 478-pt face mesh + MCQs):
- Zero camera, zero face mesh, zero MCQs.
- Generates 3 unique diff-grounded open prompts for ANY language or async/backend code:
  1. explain_change: Explain a specific changed hunk / block in your own words.
  2. predict_edge:   Predict the exact output / behavior on a tricky edge input.
  3. modify_twist:   Describe how you'd modify a specific line for a new requirement.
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
    total_lines = max(1, len((code or "").splitlines()))
    mid_end = min(total_lines, 10)
    return {
        "source": "deterministic-fallback",
        "model": "rule-based",
        "questions": [
            {
                "id": "q1",
                "type": "text",
                "concept": "Explain This Change",
                "time_limit_sec": 0,
                "line_start": 1,
                "line_end": mid_end,
                "question": f"Walk through lines 1–{mid_end} of '{title}': what exact problem does this logic solve and why did you structure it this way?",
                "what_to_listen_for": "Accurate reference to concrete variables, control flow, and design intent.",
            },
            {
                "id": "q2",
                "type": "text",
                "concept": "Predict Edge-Case Behavior",
                "time_limit_sec": 0,
                "line_start": 1,
                "line_end": min(total_lines, 16),
                "question": "Pick one tricky edge input (empty, null, negative, duplicate, or boundary value) and predict the exact output or error this code produces.",
                "what_to_listen_for": "Correctly traces an actual branch and predicts the concrete result.",
            },
            {
                "id": "q3",
                "type": "text",
                "concept": "Requirement Twist",
                "time_limit_sec": 0,
                "line_start": 1,
                "line_end": mid_end,
                "question": "If this code had to handle 10x larger inputs or an extra validation rule in production, what specific line(s) would you change and why?",
                "what_to_listen_for": "Actionable modification tied to specific lines, performance, or safety.",
            },
        ],
    }


def generate_code_defense_plan(
    title: str,
    code: str,
    language: str = "code",
    cues: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Generate 3 unique open walkthrough prompts (NO MCQs) grounded in the PR diff / snippet."""
    safe_code = (code or "")[:_MAX_SNIPPET_CHARS]
    api_key = gemini_client._get_api_key()
    if not api_key or len(safe_code.strip()) < 15:
        return _fallback_custom_defense(title, safe_code)

    numbered = gemini_client._numbered_code(safe_code)
    total_lines = max(1, len(safe_code.splitlines()))
    prompt = f"""You are a staff engineer running a calm, camera-free, MCQ-free PR ownership walkthrough.
Title: {title}
Language: {language}
Code / Diff (numbered lines):
{numbered}

Generate EXACTLY 3 open-ended prompts strictly referencing actual lines/variables in this code:
1. q1 — concept: "Explain This Change" (ask WHY a specific changed hunk/block works the way it does)
2. q2 — concept: "Predict Edge-Case Behavior" (give 1 concrete tricky input/case and ask them to predict the EXACT output or behavior)
3. q3 — concept: "Requirement Twist" (ask how they would modify a specific line if a requirement changed or an edge bug appeared)

Return ONLY valid JSON:
{{
  "questions": [
    {{
      "id": "q1",
      "type": "text",
      "concept": "Explain This Change",
      "time_limit_sec": 0,
      "line_start": 1,
      "line_end": {min(total_lines, 10)},
      "question": "Specific question citing actual lines or identifiers...",
      "what_to_listen_for": "Concise grading rubric"
    }},
    {{
      "id": "q2",
      "type": "text",
      "concept": "Predict Edge-Case Behavior",
      "time_limit_sec": 0,
      "line_start": 1,
      "line_end": {min(total_lines, 14)},
      "question": "Given concrete input X, what does this code return/do and why?",
      "what_to_listen_for": "Exact predicted behavior"
    }},
    {{
      "id": "q3",
      "type": "text",
      "concept": "Requirement Twist",
      "time_limit_sec": 0,
      "line_start": 1,
      "line_end": {min(total_lines, 12)},
      "question": "How would you update line N if requirement Y changed?",
      "what_to_listen_for": "Concrete code change"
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
                if isinstance(qs, list) and len(qs) == 3:
                    for q in qs:
                        q["type"] = "text"
                        q["time_limit_sec"] = 0
                    return {"source": "gemini", "model": model, "questions": qs}
            except Exception:
                continue
    except Exception:
        pass

    return _fallback_custom_defense(title, safe_code)
