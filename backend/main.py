"""WordWise API. Run locally with: uvicorn main:app --reload --port 8000"""

import json
from typing import Literal
from uuid import UUID

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

import config
import database
import speech
from errors import ApiError

WORDS = json.loads((config.BASE_DIR / "words.json").read_text(encoding="utf-8"))
WORDS_BY_ID = {word["id"]: word for word in WORDS}

app = FastAPI(title="WordWise API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.FRONTEND_ORIGINS,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type"],
)


def error_json(status, code, message):
    return JSONResponse({"error": {"code": code, "message": message}}, status_code=status)


@app.exception_handler(ApiError)
def handle_api_error(_request: Request, error: ApiError):
    return error_json(error.status, error.code, error.message)


@app.exception_handler(RequestValidationError)
def handle_bad_input(_request: Request, _error: RequestValidationError):
    return error_json(422, "invalid_request", "Some of the submitted values were not valid.")


def find_word(word_id):
    if word_id not in WORDS_BY_ID:
        raise ApiError(404, "word_not_found", "That word is not in the word bank.")
    return WORDS_BY_ID[word_id]


class Phoneme(BaseModel):
    phoneme: str = Field(max_length=16)
    score: float | None = Field(default=None, ge=0, le=100)
    heardAs: str | None = Field(default=None, max_length=16)


class Feedback(BaseModel):
    errorType: str | None = Field(default=None, max_length=40)
    heardText: str | None = Field(default=None, max_length=200)
    phonemes: list[Phoneme] = Field(default_factory=list, max_length=40)


class Attempt(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sessionId: UUID
    wordId: str = Field(max_length=40)
    score: float = Field(ge=0, le=100)
    feedback: Feedback


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "speechConfigured": speech.is_configured(),
        "storage": "turso" if config.TURSO_DATABASE_URL else ("none" if config.IS_SERVERLESS else "sqlite"),
    }


@app.get("/api/words")
def words(difficulty: Literal["beginner", "intermediate", "advanced"] | None = None):
    return {
        "locale": config.LOCALE,
        "passThreshold": config.PASS_THRESHOLD,
        "speechConfigured": speech.is_configured(),
        "words": [word for word in WORDS if difficulty in (None, word["difficulty"])],
    }


@app.get("/api/speech/token")
def speech_token(response: Response, fresh: bool = False):
    token, expires_in = speech.get_token(fresh)
    response.headers["Cache-Control"] = "no-store"
    return {"token": token, "region": config.AZURE_SPEECH_REGION, "expiresIn": expires_in}


@app.get("/api/speech/audio/{word_id}")
def speech_audio(word_id: str):
    audio = speech.synthesize(find_word(word_id)["word"])
    # The CDN and the browser keep each clip, so Azure is asked for it rarely.
    headers = {"Cache-Control": "public, max-age=86400, s-maxage=2592000"}
    return Response(audio, media_type="audio/mpeg", headers=headers)


@app.post("/api/attempts", status_code=201)
def create_attempt(attempt: Attempt):
    word = find_word(attempt.wordId)
    passed = attempt.score >= config.PASS_THRESHOLD
    saved = database.save_attempt(
        str(attempt.sessionId), word, attempt.score, passed, attempt.feedback.model_dump()
    )
    return {"id": saved["id"], "attemptNumber": saved["attempt_number"], "passed": passed}


@app.get("/api/progress/{session_id}")
def progress(session_id: UUID, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return {"totalWords": len(WORDS), **database.get_progress(str(session_id))}


@app.delete("/api/progress/{session_id}", status_code=204)
def reset_progress(session_id: UUID):
    database.delete_progress(str(session_id))
