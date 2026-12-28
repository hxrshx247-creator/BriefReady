# BriefReady

Turns a vague request or Hinglish WhatsApp chat into a website brief that shows what the client really agreed to. Built by team FORGE ONE for HackTheFuture.

**No client quote, no confirmation.** Every point is Confirmed, Unclear or Missing, and only code in `backend/app/checks.py` can confirm one.

| Folder | What is in it |
| --- | --- |
| `contract/` | What the frontend and backend agree on. Start with [CONTRACT.md](contract/CONTRACT.md) |
| `backend/` | Python and FastAPI. Stores nothing and never logs a chat |
| `frontend/` | The typed API client. The review screen comes next |

## Run the backend

```bash
cd backend
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
python -m pytest
```

How a review is made: `parser.py` splits the chat, `claims.py` finds possible points using the phrase list in `phrases.py`, `checks.py` runs the five checks, `questions.py` writes up to five questions, and `review.py` joins them.

## Known limits

- Rules only. No AI model is connected yet.
- Reads English and Hinglish in English letters. Messages in other scripts are flagged for the user to read.
- The labelled chats in `backend/tests/chats.json` are invented, so real chats may do worse.

## AI disclosure

The contract, backend code, tests and sample chats in this repository were written with Claude.
