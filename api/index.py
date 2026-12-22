"""SkillPulse FastAPI backend (deployed on Vercel under /api/py/*)."""

from __future__ import annotations

import os
import sys
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# Ensure sibling modules in api/ import cleanly on both Vercel and local uvicorn.
_API_DIR = os.path.dirname(os.path.abspath(__file__))
if _API_DIR not in sys.path:
    sys.path.insert(0, _API_DIR)

import db  # noqa: E402
import gemini_client  # noqa: E402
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
    answer: str


class TtsRequest(BaseModel):
    text: str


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
def get_random_problem(req: RandomProblemRequest):
    selected = problems.pick_random_problem(exclude_ids=req.exclude_ids)
    return problems.public_problem_payload(selected)


@app.get("/api/py/problems/{problem_id}")
def get_problem_by_id(problem_id: str):
    prob = problems.PROBLEM_MAP.get(problem_id)
    if not prob:
        raise HTTPException(status_code=404, detail="Problem not found")
    return problems.public_problem_payload(prob)


@app.post("/api/py/sessions/submit")
def submit_session(req: SubmitSessionRequest):
    prob = problems.PROBLEM_MAP.get(req.problem_id)
    if not prob:
        raise HTTPException(status_code=404, detail="Problem not found")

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
    )

    # Cap timeline snapshots to keep storage lightweight (~5-15 KB max).
    trimmed_timeline = req.timeline[-30:]

    record = {
        "id": session_id,
        "candidate_label": (req.candidate_label or "Anonymous Candidate").strip()[:60],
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

    evaluation = gemini_client.evaluate_defense_answer(
        problem_title=session["problem_title"],
        code=session["code"],
        question=target_q,
        answer=req.answer,
    )

    concept_name = target_q.get("concept", "Core Logic")
    qa_list: List[Dict[str, Any]] = list(session.get("qa_transcript") or [])
    qa_entry = {
        "question_id": req.question_id,
        "concept": concept_name,
        "question": target_q.get("question", ""),
        "answer": req.answer.strip()[:2000],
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


@app.post("/api/py/sessions/{session_id}/finalize")
def finalize_session(session_id: str):
    session = db.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    trust_card = scoring.compute_trust_card(
        public_passed=session.get("public_passed", 0),
        public_total=session.get("public_total", 0),
        hidden_passed=session.get("hidden_passed", 0),
        hidden_total=session.get("hidden_total", 0),
        cues=session.get("cues") or {},
        concept_checks=session.get("concept_checks") or [],
    )
    session["trust_card"] = trust_card
    db.save_session(session)
    return {"session_id": session_id, "trust_card": trust_card}


@app.post("/api/py/tts")
def text_to_speech(req: TtsRequest):
    return gemini_client.synthesize_tts_base64(req.text)


@app.get("/api/py/sessions")
def list_recent_sessions(limit: int = 20):
    return {"sessions": db.list_sessions(limit=max(1, min(50, limit)))}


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
