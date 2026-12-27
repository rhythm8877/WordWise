"""Proves the hosted database works: saves one test score, reads it back, then deletes it.

Uses the settings in backend/.env.production. Run with:  python check_database.py
"""

import sys
from pathlib import Path
from uuid import uuid4

from dotenv import load_dotenv

# Loaded before config, so these values win over the ones in .env.
if not load_dotenv(Path(__file__).parent / ".env.production", override=True):
    sys.exit("backend/.env.production is missing or empty. Create it first.")

import config
import database
from errors import ApiError


def main():
    if not (config.TURSO_DATABASE_URL and config.TURSO_AUTH_TOKEN):
        sys.exit("TURSO_DATABASE_URL or TURSO_AUTH_TOKEN is empty in backend/.env.production.")

    session = str(uuid4())
    word = {"id": "test", "word": "test"}
    try:
        database.save_attempt(session, word, 91.5, True, {"phonemes": []})
        print("1. Saved a test score")
        saved = database.get_progress(session)
        print(f"2. Read it back: {saved['words'][0]['bestScore']}")
        database.delete_progress(session)
        left = database.get_progress(session)["attempts"]
        print("3. Deleted it")
    except ApiError as error:
        sys.exit(f"FAILED: {error.message} ({error.__cause__})")

    if saved["words"][0]["bestScore"] != 91.5 or left != 0:
        sys.exit("FAILED: the database answered, but the values don't match.")
    print("\nAll good. The hosted database is working.")


if __name__ == "__main__":
    main()
