"""Stores attempts. Uses a local SQLite file, or Turso (hosted SQLite) when it is configured."""

import json
import sqlite3
from contextlib import closing

import httpx

import config
from errors import ApiError

SCHEMA = [
    """CREATE TABLE IF NOT EXISTS attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        word_id TEXT NOT NULL,
        word TEXT NOT NULL,
        locale TEXT NOT NULL,
        score REAL NOT NULL,
        passed INTEGER NOT NULL,
        feedback TEXT NOT NULL,
        attempt_number INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
    )""",
    "CREATE INDEX IF NOT EXISTS attempts_by_session ON attempts (session_id, word_id)",
]

_schema_ready = False


def _turso_value(value):
    if value is None:
        return {"type": "null"}
    if isinstance(value, int):  # also covers True/False
        return {"type": "integer", "value": str(int(value))}
    if isinstance(value, float):
        return {"type": "float", "value": value}
    return {"type": "text", "value": str(value)}


def _python_value(cell):
    if cell["type"] == "null":
        return None
    if cell["type"] == "integer":
        return int(cell["value"])
    if cell["type"] == "float":
        return float(cell["value"])
    return cell["value"]


def _run_turso(statements):
    url = config.TURSO_DATABASE_URL.replace("libsql://", "https://").replace("turso://", "https://")
    requests = [
        {"type": "execute", "stmt": {"sql": sql, "args": [_turso_value(v) for v in args]}}
        for sql, args in statements
    ]
    requests.append({"type": "close"})
    try:
        response = httpx.post(
            f"{url.rstrip('/')}/v2/pipeline",
            headers={"Authorization": f"Bearer {config.TURSO_AUTH_TOKEN}"},
            json={"requests": requests},
            timeout=10,
        )
        response.raise_for_status()
        results = response.json()["results"]
        if any(result["type"] != "ok" for result in results):
            raise ValueError("Turso rejected a statement")
    except (httpx.HTTPError, ValueError, KeyError) as error:
        raise ApiError(502, "storage_error", "Progress could not be saved or loaded.") from error

    tables = []
    for result in results[:-1]:
        table = result["response"]["result"]
        names = [column["name"] for column in table["cols"]]
        tables.append([dict(zip(names, map(_python_value, row))) for row in table["rows"]])
    return tables


def _run_sqlite(statements):
    with closing(sqlite3.connect(config.SQLITE_PATH)) as connection, connection:
        connection.row_factory = sqlite3.Row
        return [[dict(row) for row in connection.execute(sql, args)] for sql, args in statements]


def run(*statements):
    """Run (sql, args) pairs in order and return a list of rows for each."""
    global _schema_ready
    if config.TURSO_DATABASE_URL:
        runner = _run_turso
    elif config.IS_SERVERLESS:
        raise ApiError(503, "storage_not_configured", "The hosted database is not set up yet.")
    else:
        runner = _run_sqlite

    if not _schema_ready:
        runner([(sql, ()) for sql in SCHEMA])
        _schema_ready = True
    return runner(list(statements))


def save_attempt(session_id, word, score, passed, feedback):
    rows = run(
        (
            """INSERT INTO attempts (session_id, word_id, word, locale, score, passed, feedback, attempt_number)
               SELECT ?, ?, ?, ?, ?, ?, ?, COUNT(*) + 1 FROM attempts WHERE session_id = ? AND word_id = ?
               RETURNING id, attempt_number""",
            (
                session_id, word["id"], word["word"], config.LOCALE, float(score), int(passed),
                json.dumps(feedback), session_id, word["id"],
            ),
        )
    )
    return rows[0][0]


def get_progress(session_id):
    words, recent = run(
        (
            """SELECT word_id AS wordId, word, COUNT(*) AS attempts, MAX(score) AS bestScore, MAX(passed) AS passed
               FROM attempts WHERE session_id = ? GROUP BY word_id, word ORDER BY MAX(id) DESC""",
            (session_id,),
        ),
        (
            """SELECT word, score, passed, attempt_number AS attemptNumber, created_at AS createdAt
               FROM attempts WHERE session_id = ? ORDER BY id DESC LIMIT 10""",
            (session_id,),
        ),
    )
    for row in words + recent:
        row["passed"] = bool(row["passed"])
    return {
        "wordsAttempted": len(words),
        "wordsPassed": sum(row["passed"] for row in words),
        "attempts": sum(row["attempts"] for row in words),
        "words": words,
        "recent": recent,
    }


def delete_progress(session_id):
    run(("DELETE FROM attempts WHERE session_id = ?", (session_id,)))
