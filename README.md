# BriefReady

Turns a vague request or Hinglish WhatsApp chat into a website brief that shows what the client really agreed to. Built by team FORGE ONE for HackTheFuture.

**Live:** https://briefready-ten-nu.vercel.app

**No client quote, no confirmation.** Every point is Confirmed, Unclear or Missing, and only code in `backend/app/checks.py` can confirm one.

| Folder | What is in it |
| --- | --- |
| `contract/` | What the frontend and backend agree on. Start with [CONTRACT.md](contract/CONTRACT.md) |
| `backend/` | Python and FastAPI. Stores nothing and never logs a chat |
| `frontend/` | React, TypeScript and Vite. Three screens: start, paste, review. `src/lib/view.ts` holds the section labels and the edit rule |

## Run the backend

```bash
cd backend
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
python -m pytest
```

## Run the screen

With the backend running on port 8000, in a second terminal:

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
npm test
npm run build
```

`vercel.json` puts both halves on one address. `npx vercel dev --local` runs it that way on your computer.

## How it works

How a review is made: `parser.py` splits the chat, `claims.py` finds possible points using the phrase list in `phrases.py`, `checks.py` runs the five checks, `questions.py` writes up to five questions, and `review.py` joins them.

## Known limits

- Rules only. No AI model is connected yet.
- Reads English and Hinglish in English letters. Messages in other scripts are flagged for the user to read.
- The labelled chats in `backend/tests/chats.json` are invented, so real chats may do worse.

## AI disclosure

The contract, backend and frontend code, tests and sample chats in this repository were written with Claude.
