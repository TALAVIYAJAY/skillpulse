"""Lightweight salted PBKDF2 password auth & HMAC-signed session tokens (stdlib only)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from typing import Any, Dict, Optional

_ITERATIONS = 120_000
_TOKEN_TTL_SEC = 60 * 60 * 24 * 7  # 7 days
_DEV_FALLBACK_SECRET = secrets.token_hex(32)


def _signing_secret() -> bytes:
    raw = (
        os.getenv("AUTH_SECRET", "").strip()
        or os.getenv("DATABASE_URL", "").strip()
        or os.getenv("GEMINI_API_KEY", "").strip()
        or _DEV_FALLBACK_SECRET
    )
    return hashlib.sha256(f"skillpulse-auth-v1:{raw}".encode("utf-8")).digest()


def normalize_email(email: str) -> str:
    return (email or "").strip().lower()


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        _ITERATIONS,
    )
    return f"{salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt, expected_hex = stored_hash.split("$", 1)
    except ValueError:
        return False
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        _ITERATIONS,
    )
    return hmac.compare_digest(dk.hex(), expected_hex)


def create_session_token(email: str, name: str) -> str:
    payload = {
        "email": normalize_email(email),
        "name": (name or "").strip()[:60],
        "exp": int(time.time()) + _TOKEN_TTL_SEC,
    }
    payload_b64 = base64.urlsafe_b64encode(
        json.dumps(payload, separators=(",", ":")).encode("utf-8")
    ).decode("ascii").rstrip("=")
    sig = hmac.new(_signing_secret(), payload_b64.encode("ascii"), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")
    return f"{payload_b64}.{sig_b64}"


def verify_session_token(token: str) -> Optional[Dict[str, Any]]:
    if not token or "." not in token:
        return None
    try:
        payload_b64, sig_b64 = token.split(".", 1)
        expected_sig = hmac.new(
            _signing_secret(), payload_b64.encode("ascii"), hashlib.sha256
        ).digest()
        expected_b64 = base64.urlsafe_b64encode(expected_sig).decode("ascii").rstrip("=")
        if not hmac.compare_digest(sig_b64, expected_b64):
            return None
        padded = payload_b64 + "=" * (-len(payload_b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None
