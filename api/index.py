"""SkillPulse FastAPI backend (deployed on Vercel under /api/py/*)."""

from __future__ import annotations

import os
import sys
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import Cookie, FastAPI, Header, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# Ensure sibling modules in api/ import cleanly on both Vercel and local uvicorn.
_API_DIR = os.path.dirname(os.path.abspath(__file__))
if _API_DIR not in sys.path:
    sys.path.insert(0, _API_DIR)

import auth  # noqa: E402
import db  # noqa: E402
import gemini_client  # noqa: E402
import pr_verifier  # noqa: E402
import problems  # noqa: E402
import scoring  # noqa: E402

load_dotenv()

app = FastAPI(title="SkillPulse API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SignupRequest(BaseModel):
    name: str
    email: str
    password: str


class LoginRequest(BaseModel):
    email: str
    password: str


class RandomProblemRequest(BaseModel):
    exclude_ids: List[str] = Field(default_factory=list)


class SubmitSessionRequest(BaseModel):
    candidate_label: str = "Anonymous Candidate"
    problem_id: str
    language: str = "javascript"
    code: str
    public_passed: int = 0
    public_total: int = 0
    hidden_passed: int = 0
    hidden_total: int = 0
    cues: Dict[str, Any] = Field(default_factory=dict)
    timeline: List[Dict[str, Any]] = Field(default_factory=list)


class AnswerRequest(BaseModel):
    question_id: str
    answer: str = ""
    selected_indices: Optional[List[int]] = None


class BatchFinalizeRequest(BaseModel):
    answers: List[AnswerRequest] = Field(default_factory=list)


class TtsRequest(BaseModel):
    text: str


class SttRequest(BaseModel):
    audio_base64: str
    mime_type: str = "audio/webm"


class FetchPrRequest(BaseModel):
    url: str


class StartVerifyRequest(BaseModel):
    title: str
    code: str
    language: str = "code"
    source_type: str = "snippet"  # "pr" or "snippet"
    source_url: Optional[str] = None
    cues: Dict[str, Any] = Field(default_factory=dict)


_COOKIE_NAME = "sp_session"
_COOKIE_MAX_AGE = 60 * 60 * 24 * 7  # 7 days


def _set_auth_cookie(response: Response, token: str) -> None:
    is_prod = bool(os.getenv("VERCEL"))
    response.set_cookie(
        key=_COOKIE_NAME,
        value=token,
        max_age=_COOKIE_MAX_AGE,
        httponly=True,
        samesite="lax",
        secure=is_prod,
        path="/",
    )


def _extract_token(
    authorization: Optional[str],
    cookie_token: Optional[str],
) -> Optional[str]:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization.split(" ", 1)[1].strip()
    if cookie_token:
        return cookie_token.strip()
    return None


def _require_user(
    authorization: Optional[str],
    cookie_token: Optional[str] = None,
) -> Dict[str, Any]:
    token = _extract_token(authorization, cookie_token)
    if not token:
        raise HTTPException(status_code=401, detail="Please sign in to start an assessment.")
    payload = auth.verify_session_token(token)
    if not payload or not payload.get("email"):
        raise HTTPException(status_code=401, detail="Session expired. Please sign in again.")
    return payload


@app.post("/api/py/auth/signup")
def signup(req: SignupRequest, response: Response):
    email = auth.normalize_email(req.email)
    name = (req.name or "").strip()
    password = req.password or ""
    if not name or len(name) < 2:
        raise HTTPException(status_code=400, detail="Please enter your full name.")
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")
    try:
        user = db.create_user(email=email, name=name, password_hash=auth.hash_password(password))
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    token = auth.create_session_token(email=user["email"], name=user["name"])
    _set_auth_cookie(response, token)
    return {
        "token": token,
        "user": {"email": user["email"], "name": user["name"]},
        "history": {"attempt_count": 0, "attempted_problem_ids": []},
    }


@app.post("/api/py/auth/login")
def login(req: LoginRequest, response: Response):
    email = auth.normalize_email(req.email)
    user = db.get_user(email)
    if not user or not auth.verify_password(req.password or "", user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    token = auth.create_session_token(email=user["email"], name=user["name"])
    _set_auth_cookie(response, token)
    history = db.get_user_history(user["email"])
    return {
        "token": token,
        "user": {"email": user["email"], "name": user["name"]},
        "history": history,
    }


@app.post("/api/py/auth/logout")
def logout(response: Response):
    response.delete_cookie(key=_COOKIE_NAME, path="/")
    return {"ok": True}


@app.get("/api/py/auth/me")
def get_me(
    authorization: Optional[str] = Header(default=None),
    sp_session: Optional[str] = Cookie(default=None),
):
    payload = _require_user(authorization, sp_session)
    history = db.get_user_history(payload["email"])
    return {
        "user": {"email": payload["email"], "name": payload.get("name", payload["email"])},
        "history": history,
    }


@app.get("/api/py/health")
def health_check():
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    database_url = os.getenv("DATABASE_URL", "").strip()
    gemini_ready = bool(gemini_key and gemini_key != "your_gemini_api_key_here")
    database_ready = bool(database_url)
    return {
        "status": "ok",
        "service": "skillpulse-api",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "problem_count": len(problems.PROBLEMS),
        "env": {
            "gemini_configured": gemini_ready,
            "database_configured": database_ready,
        },
    }


@app.get("/api/py/problems")
def get_all_problems():
    return {
        "problems": [
            {
                "id": p["id"],
                "title": p["title"],
                "track": p["track"],
                "difficulty": p["difficulty"],
                "estimated_minutes": p["estimated_minutes"],
            }
            for p in problems.PROBLEMS
        ]
    }


@app.post("/api/py/problems/random")
def get_random_problem(
    req: RandomProblemRequest,
    authorization: Optional[str] = Header(default=None),
    sp_session: Optional[str] = Cookie(default=None),
):
    excluded = list(req.exclude_ids or [])
    tok = _extract_token(authorization, sp_session)
    if tok:
        payload = auth.verify_session_token(tok)
        if payload and payload.get("email"):
            history = db.get_user_history(payload["email"])
            excluded = sorted(set(excluded) | set(history.get("attempted_problem_ids", [])))
    selected = problems.pick_random_problem(exclude_ids=excluded)
    return problems.public_problem_payload(selected)


@app.get("/api/py/problems/{problem_id}")
def get_problem_by_id(problem_id: str):
    prob = problems.PROBLEM_MAP.get(problem_id)
    if not prob:
        raise HTTPException(status_code=404, detail="Problem not found")
    return problems.public_problem_payload(prob)


@app.post("/api/py/sessions/submit")
def submit_session(
    req: SubmitSessionRequest,
    authorization: Optional[str] = Header(default=None),
    sp_session: Optional[str] = Cookie(default=None),
):
    user = _require_user(authorization, sp_session)
    prob = problems.PROBLEM_MAP.get(req.problem_id)
    if not prob:
        raise HTTPException(status_code=404, detail="Problem not found")

    history = db.get_user_history(user["email"])
    attempt_number = int(history.get("attempt_count", 0)) + 1

    session_id = uuid.uuid4().hex[:12]
    defense_plan = gemini_client.generate_defense_plan(
        problem=prob,
        code=req.code,
        public_passed=req.public_passed,
        public_total=req.public_total,
        hidden_passed=req.hidden_passed,
        hidden_total=req.hidden_total,
        cues=req.cues,
    )

    concept_checks = [
        {"concept": q.get("concept", "Core Logic"), "status": "unverified", "score": 0}
        for q in defense_plan.get("questions", [])
    ]

    initial_trust = scoring.compute_trust_card(
        public_passed=req.public_passed,
        public_total=req.public_total,
        hidden_passed=req.hidden_passed,
        hidden_total=req.hidden_total,
        cues=req.cues,
        concept_checks=concept_checks,
        submitted_code=req.code,
    )

    # Cap timeline snapshots to keep storage lightweight (~5-15 KB max).
    trimmed_timeline = req.timeline[-30:]

    record = {
        "id": session_id,
        "candidate_label": (user.get("name") or req.candidate_label or user["email"]).strip()[:60],
        "user_email": user["email"],
        "attempt_number": attempt_number,
        "problem_id": prob["id"],
        "problem_title": prob["title"],
        "track": prob["track"],
        "language": req.language,
        "code": req.code[:12000],
        "public_passed": req.public_passed,
        "public_total": req.public_total,
        "hidden_passed": req.hidden_passed,
        "hidden_total": req.hidden_total,
        "cues": req.cues,
        "timeline": trimmed_timeline,
        "defense_plan": defense_plan,
        "qa_transcript": [],
        "concept_checks": concept_checks,
        "trust_card": initial_trust,
        "is_demo": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }

    saved = db.save_session(record)
    return {
        "session_id": saved["id"],
        "defense_plan": defense_plan,
        "concept_checks": concept_checks,
        "trust_card": initial_trust,
    }


@app.post("/api/py/sessions/{session_id}/answer")
def answer_question(session_id: str, req: AnswerRequest):
    session = db.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    questions = (session.get("defense_plan") or {}).get("questions") or []
    target_q = next((q for q in questions if q.get("id") == req.question_id), None)
    if not target_q:
        raise HTTPException(status_code=404, detail="Question not found")

    prob = problems.PROBLEM_MAP.get(session["problem_id"], {})
    evaluation = gemini_client.evaluate_defense_answer(
        problem_title=session["problem_title"],
        code=session["code"],
        question=target_q,
        answer=req.answer,
        reference_solution=prob.get("reference_solution", ""),
        selected_indices=req.selected_indices,
    )

    display_answer = req.answer.strip()[:2000]
    if target_q.get("type") in ("single_mcq", "multi_mcq"):
        opts = target_q.get("options") or []
        chosen_labels = [
            opts[i] for i in (req.selected_indices or []) if 0 <= i < len(opts)
        ]
        display_answer = "; ".join(chosen_labels) if chosen_labels else "(No selection)"

    concept_name = target_q.get("concept", "Core Logic")
    qa_list: List[Dict[str, Any]] = list(session.get("qa_transcript") or [])
    qa_entry = {
        "question_id": req.question_id,
        "concept": concept_name,
        "question": target_q.get("question", ""),
        "answer": display_answer,
        "status": evaluation["status"],
        "score": evaluation["score"],
        "feedback": evaluation["feedback"],
        "follow_up": evaluation.get("follow_up", ""),
    }

    replaced = False
    for i, existing in enumerate(qa_list):
        if existing.get("question_id") == req.question_id:
            qa_list[i] = qa_entry
            replaced = True
            break
    if not replaced:
        qa_list.append(qa_entry)

    concept_checks: List[Dict[str, Any]] = list(session.get("concept_checks") or [])
    for c in concept_checks:
        if c.get("concept") == concept_name:
            c["status"] = evaluation["status"]
            c["score"] = evaluation["score"]
            break

    trust_card = scoring.compute_trust_card(
        public_passed=session.get("public_passed", 0),
        public_total=session.get("public_total", 0),
        hidden_passed=session.get("hidden_passed", 0),
        hidden_total=session.get("hidden_total", 0),
        cues=session.get("cues") or {},
        concept_checks=concept_checks,
        submitted_code=session.get("code", ""),
    )

    session["qa_transcript"] = qa_list
    session["concept_checks"] = concept_checks
    session["trust_card"] = trust_card
    db.save_session(session)

    return {
        "evaluation": evaluation,
        "concept_checks": concept_checks,
        "qa_transcript": qa_list,
        "trust_card": trust_card,
    }


@app.post("/api/py/sessions/{session_id}/batch-finalize")
def batch_finalize_session(session_id: str, req: BatchFinalizeRequest):
    """Evaluate ALL submitted answers + integrity in ONE single Gemini API call."""
    session = db.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    questions = (session.get("defense_plan") or {}).get("questions") or []
    submitted_map = {
        a.question_id: {"answer": a.answer, "selected_indices": a.selected_indices or []}
        for a in req.answers
    }
    is_walkthrough = str(session.get("problem_id", "")).startswith("custom-")
    prob = problems.PROBLEM_MAP.get(session["problem_id"], {})

    batched = gemini_client.batch_evaluate_session(
        problem_title=session["problem_title"],
        code=session.get("code", ""),
        questions=questions,
        submitted_answers=submitted_map,
        cues=session.get("cues") or {},
        reference_solution=prob.get("reference_solution", ""),
        include_integrity=not is_walkthrough,
    )

    trust_card = scoring.compute_trust_card(
        public_passed=session.get("public_passed", 0),
        public_total=session.get("public_total", 0),
        hidden_passed=session.get("hidden_passed", 0),
        hidden_total=session.get("hidden_total", 0),
        cues=session.get("cues") or {},
        concept_checks=batched["concept_checks"],
        submitted_code=session.get("code", ""),
        integrity_review=batched.get("integrity_review"),
    )

    session["qa_transcript"] = batched["qa_transcript"]
    session["concept_checks"] = batched["concept_checks"]
    session["trust_card"] = trust_card
    db.save_session(session)

    return {
        "session_id": session_id,
        "qa_transcript": batched["qa_transcript"],
        "concept_checks": batched["concept_checks"],
        "trust_card": trust_card,
    }


@app.post("/api/py/sessions/{session_id}/finalize")
def finalize_session(session_id: str):
    session = db.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    integrity_review = gemini_client.assess_integrity(
        problem_title=session["problem_title"],
        code=session.get("code", ""),
        cues=session.get("cues") or {},
        qa_transcript=session.get("qa_transcript") or [],
    )
    trust_card = scoring.compute_trust_card(
        public_passed=session.get("public_passed", 0),
        public_total=session.get("public_total", 0),
        hidden_passed=session.get("hidden_passed", 0),
        hidden_total=session.get("hidden_total", 0),
        cues=session.get("cues") or {},
        concept_checks=session.get("concept_checks") or [],
        submitted_code=session.get("code", ""),
        integrity_review=integrity_review,
    )
    session["trust_card"] = trust_card
    db.save_session(session)
    return {"session_id": session_id, "trust_card": trust_card}


@app.post("/api/py/tts")
def text_to_speech(req: TtsRequest):
    return gemini_client.synthesize_tts_base64(req.text)


@app.post("/api/py/stt")
def speech_to_text(req: SttRequest):
    return gemini_client.transcribe_audio_base64(req.audio_base64, req.mime_type)


@app.post("/api/py/verify/fetch-pr")
def verify_fetch_pr(req: FetchPrRequest):
    """Fetch a public GitHub PR diff (capped to 200 lines, zero OAuth required)."""
    try:
        return pr_verifier.fetch_github_pr(req.url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/py/verify/start")
def verify_start_session(
    req: StartVerifyRequest,
    authorization: Optional[str] = Header(default=None),
    sp_session: Optional[str] = Cookie(default=None),
):
    """Create a Proof-of-Work defense session for ANY public PR diff or private code snippet."""
    user = _require_user(authorization, sp_session)
    code = (req.code or "").strip()
    if len(code) < 20:
        raise HTTPException(status_code=400, detail="Please provide at least 20 characters of code or diff.")

    history = db.get_user_history(user["email"])
    attempt_number = int(history.get("attempt_count", 0)) + 1
    session_id = uuid.uuid4().hex[:12]
    clean_title = (req.title or "Custom Code Verification").strip()[:100]

    defense_plan = pr_verifier.generate_code_defense_plan(
        title=clean_title,
        code=code,
        language=req.language or "code",
        cues=req.cues,
    )

    concept_checks = [
        {"concept": q.get("concept", "Core Logic"), "status": "unverified", "score": 0}
        for q in defense_plan.get("questions", [])
    ]

    initial_trust = scoring.compute_trust_card(
        public_passed=0,
        public_total=0,
        hidden_passed=0,
        hidden_total=0,
        cues=req.cues,
        concept_checks=concept_checks,
        submitted_code=code,
    )

    record = {
        "id": session_id,
        "candidate_label": (user.get("name") or user["email"]).strip()[:60],
        "user_email": user["email"],
        "attempt_number": attempt_number,
        "problem_id": f"custom-{req.source_type}",
        "problem_title": clean_title,
        "track": "Public PR Defense" if req.source_type == "pr" else "Own Code Defense",
        "language": req.language or "code",
        "code": code[:12000],
        "public_passed": 0,
        "public_total": 0,
        "hidden_passed": 0,
        "hidden_total": 0,
        "cues": req.cues,
        "timeline": [
            {
                "t": 0,
                "event": "session_started",
                "note": f"Loaded {req.source_type.upper()}: {clean_title}",
                "code": code[:12000],
            }
        ],
        "defense_plan": defense_plan,
        "qa_transcript": [],
        "concept_checks": concept_checks,
        "trust_card": initial_trust,
        "is_demo": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }

    saved = db.save_session(record)
    return {
        "session_id": saved["id"],
        "defense_plan": defense_plan,
        "concept_checks": concept_checks,
        "trust_card": initial_trust,
    }


@app.get("/api/py/sessions")
def list_recent_sessions(limit: int = 20):
    return {"sessions": db.list_sessions(limit=max(1, min(50, limit)))}


@app.get("/api/py/my-sessions")
def list_my_sessions(
    limit: int = 20,
    authorization: Optional[str] = Header(default=None),
    sp_session: Optional[str] = Cookie(default=None),
):
    payload = _require_user(authorization, sp_session)
    return {"sessions": db.list_user_sessions(payload["email"], limit=max(1, min(50, limit)))}


@app.get("/api/py/sessions/{session_id}")
def get_session_report(session_id: str):
    session = db.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return session


@app.get("/api/py/sessions/{session_id}/export")
def export_session_ats(session_id: str):
    """ATS / DevSpot-friendly JSON export with zero biometric data."""
    session = db.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    tc = session.get("trust_card") or {}
    return {
        "schema": "skillpulse.trust-card.v1",
        "session_id": session["id"],
        "candidate_label": session.get("candidate_label"),
        "problem": {
            "id": session["problem_id"],
            "title": session["problem_title"],
            "track": session["track"],
        },
        "tests": {
            "public": f"{session.get('public_passed', 0)}/{session.get('public_total', 0)}",
            "hidden": f"{session.get('hidden_passed', 0)}/{session.get('hidden_total', 0)}",
        },
        "score": tc.get("total_score"),
        "recommendation": tc.get("level"),
        "breakdown": tc.get("breakdown"),
        "reasons": tc.get("reasons", []),
        "concept_checks": session.get("concept_checks", []),
        "numeric_cues": session.get("cues", {}),
        "biometric_data_stored": False,
        "created_at": session.get("created_at"),
    }
