import os
from datetime import datetime, timezone

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

app = FastAPI(title="SkillPulse API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/py/health")
def health_check():
    """Verify FastAPI is live and report boolean env readiness without leaking secrets."""
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    database_url = os.getenv("DATABASE_URL", "").strip()

    gemini_ready = bool(gemini_key and gemini_key != "your_gemini_api_key_here")
    database_ready = bool(database_url)

    return {
        "status": "ok",
        "service": "skillpulse-api",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "env": {
            "gemini_configured": gemini_ready,
            "database_configured": database_ready,
        },
    }
