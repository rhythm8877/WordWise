import sys
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).parent.parent))

import config
import database
import main


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "SQLITE_PATH", str(tmp_path / "test.db"))
    monkeypatch.setattr(config, "TURSO_DATABASE_URL", "")
    monkeypatch.setattr(config, "AZURE_SPEECH_KEY", "")
    monkeypatch.setattr(config, "IS_SERVERLESS", False)
    monkeypatch.setattr(database, "_schema_ready", False)
    return TestClient(main.app)


def attempt(session, word="think", score=50, **extra):
    return {"sessionId": session, "wordId": word, "score": score, "feedback": {"phonemes": []}, **extra}


def test_health_and_words(client):
    assert client.get("/api/health").json()["status"] == "ok"
    body = client.get("/api/words").json()
    assert body["locale"] == "en-US"
    beginner = client.get("/api/words?difficulty=beginner").json()["words"]
    assert {word["difficulty"] for word in beginner} == {"beginner"}


def test_word_bank_is_complete():
    ids = [word["id"] for word in main.WORDS]
    assert len(ids) == len(set(ids))
    for level in ("beginner", "intermediate", "advanced"):
        assert sum(word["difficulty"] == level for word in main.WORDS) >= 40
    for word in main.WORDS:
        assert all(word[field] for field in ("word", "meaning", "exampleSentence", "ipa", "pronunciationHint"))


def test_attempts_progress_and_reset(client):
    session = str(uuid4())
    first = client.post("/api/attempts", json=attempt(session, score=79.9)).json()
    second = client.post("/api/attempts", json=attempt(session, score=80)).json()
    client.post("/api/attempts", json=attempt(str(uuid4()), score=99))
    assert (first["passed"], first["attemptNumber"]) == (False, 1)
    assert (second["passed"], second["attemptNumber"]) == (True, 2)

    progress = client.get(f"/api/progress/{session}").json()
    assert (progress["wordsAttempted"], progress["wordsPassed"], progress["attempts"]) == (1, 1, 2)
    assert progress["words"][0]["bestScore"] == 80

    assert client.delete(f"/api/progress/{session}").status_code == 204
    assert client.get(f"/api/progress/{session}").json()["attempts"] == 0


@pytest.mark.parametrize("change", [{"score": 101}, {"sessionId": "nope"}, {"audio": "raw"}])
def test_bad_input_is_rejected(client, change):
    response = client.post("/api/attempts", json={**attempt(str(uuid4())), **change})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "invalid_request"


def test_unknown_word_and_missing_azure_key(client):
    assert client.post("/api/attempts", json=attempt(str(uuid4()), word="zzz")).status_code == 404
    response = client.get("/api/speech/token")
    assert (response.status_code, response.json()["error"]["code"]) == (503, "speech_not_configured")


def test_serverless_without_turso_refuses_temporary_storage(client, monkeypatch):
    monkeypatch.setattr(config, "IS_SERVERLESS", True)
    response = client.post("/api/attempts", json=attempt(str(uuid4())))
    assert response.json()["error"]["code"] == "storage_not_configured"


def test_cors_allows_only_the_frontend(client):
    allowed = client.get("/api/health", headers={"Origin": "http://localhost:3000"})
    blocked = client.get("/api/health", headers={"Origin": "https://example.com"})
    assert "access-control-allow-origin" in allowed.headers
    assert "access-control-allow-origin" not in blocked.headers
