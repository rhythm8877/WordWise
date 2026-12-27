"""All settings live here. Values come from environment variables or backend/.env."""

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).parent
load_dotenv(BASE_DIR / ".env")


def _env(name, default=""):
    # "or default" also covers a variable that exists but was left blank.
    return os.getenv(name, "").strip() or default


LOCALE = "en-US"
VOICE = "en-US-JennyNeural"

AZURE_SPEECH_KEY = _env("AZURE_SPEECH_KEY")
AZURE_SPEECH_REGION = _env("AZURE_SPEECH_REGION").lower().replace(" ", "")

# The one place the pass mark is set. The frontend reads it from /api/words.
PASS_THRESHOLD = float(_env("PASS_THRESHOLD", "80"))

FRONTEND_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in _env("FRONTEND_ORIGINS", "http://localhost:3000").split(",")
    if origin.strip()
]

TURSO_DATABASE_URL = _env("TURSO_DATABASE_URL")
TURSO_AUTH_TOKEN = _env("TURSO_AUTH_TOKEN")
SQLITE_PATH = _env("SQLITE_PATH", str(BASE_DIR / "wordwise.db"))

# Vercel sets VERCEL=1. Its disk is temporary, so a local SQLite file is not allowed there.
IS_SERVERLESS = bool(_env("VERCEL"))
