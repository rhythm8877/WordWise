# WordWise

WordWise helps people practice American English pronunciation one word at a time. See a word, hear it in a US voice, say it, and get a real score for the word and for each sound in it.

**Live site:** https://word-wise-1m48.vercel.app

**API health check:** https://word-wise-dusky-tau.vercel.app/api/health

## Features

- 123 words in three levels, drawn at random each session, each with a meaning, an example sentence, US IPA and an easy-to-read hint
- US English example audio from Azure, with the browser's own `en-US` voice as a fallback
- Real pronunciation scoring by Azure AI Speech, down to individual sounds
- Two kinds of session: 7 words at your own pace, or a timed challenge of 1, 2 or 3 minutes
- Pass mark of 80/100, with retry, skip and next
- Rhymes don't pass: saying "mouse" for "house" is caught by a second check of which word was said
- Results with words passed, average score across every attempt, and the hardest word
- The word on screen reacts to your voice while you speak
- Session summary, saved progress and a reset, with no account needed
- Works on phones and laptops, and respects the reduced-motion setting

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | Next.js (App Router, JavaScript), CSS Modules |
| Backend | Python, FastAPI |
| Speech | Azure AI Speech: Pronunciation Assessment and Text to Speech, `en-US` |
| Database | SQLite locally, Turso (hosted SQLite) when deployed |
| Hosting | Vercel, as two projects from this one repository |

## How it works

```
Browser ──1. asks for a short-lived token──▶ FastAPI ──uses the secret key──▶ Azure
Browser ──2. records one word, trims and levels it, sends it with that token──▶ Azure
Browser ◀─3. score for the word and each sound──────────────────────────────  Azure
Browser ──4. saves the score (never the audio)──▶ FastAPI ──▶ SQLite / Turso
```

The Azure key stays on the server. The browser only gets a token that expires within 10 minutes.

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Shows whether speech and storage are configured |
| `GET /api/words?difficulty=` | Word bank and pass mark |
| `GET /api/speech/token` | Short-lived Azure token |
| `GET /api/speech/audio/{word_id}` | Example pronunciation (MP3) |
| `POST /api/attempts` | Save a result |
| `GET /api/progress/{session_id}` | Progress for one browser |
| `DELETE /api/progress/{session_id}` | Erase that progress |

## Run it locally

You need Node.js 20.9 or newer and Python 3.13.

**Backend** (first terminal):

```bash
cd backend
python3.13 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env        # then fill in the Azure values
python check_azure.py       # proves scoring works, no microphone needed
uvicorn main:app --reload --port 8000
```

**Frontend** (second terminal):

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Run the backend tests with `pytest` inside `backend`.

## Environment variables

| Name | Where | Notes |
| --- | --- | --- |
| `AZURE_SPEECH_KEY` | Backend | Secret |
| `AZURE_SPEECH_REGION` | Backend | Short region code of the Azure resource |
| `FRONTEND_ORIGINS` | Backend | Website address allowed to call the API, no trailing slash |
| `PASS_THRESHOLD` | Backend | Optional, default 80 |
| `TURSO_DATABASE_URL` | Backend | Required when deployed |
| `TURSO_AUTH_TOKEN` | Backend | Secret, required when deployed |
| `NEXT_PUBLIC_API_URL` | Frontend | Public address of the backend |

## Azure setup

Create an Azure Speech resource on the **Free F0** tier and copy a key and the region from its **Keys and Endpoint** page. F0 includes 5 hours of speech recognition and 500,000 text-to-speech characters a month.

## Deploy

Import this repository into Vercel twice:

1. **API**: root directory `backend`. Vercel detects FastAPI. Add the backend variables above.
2. **Website**: root directory `frontend`. Set `NEXT_PUBLIC_API_URL` to the API's address.

Then set `FRONTEND_ORIGINS` on the API project to the website's address and redeploy the API.

To test the hosted database from your laptop, put the backend variables in `backend/.env.production` (ignored by Git) and run `python check_database.py`.

## Known limitations

- Azure's free tier scores one person at a time. If two people speak at once, one may be asked to try again.
- The browser reports its own score to the API, so saved progress is for the learner's benefit and isn't tamper-proof.
- The API has no rate limiting. Someone could use up the monthly free quota, but the free tier can't create charges.
- Progress belongs to one browser. Clearing site data loses the link to it.
- The pass mark is a rule of this app, not a linguistic standard.
- **Sample mode** (`/practice?sample=1`) shows the screens with made-up scores. It is always labelled, and nothing in it is saved.

## Sources

IPA was checked against the [CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict) of American English.
# WordWise
