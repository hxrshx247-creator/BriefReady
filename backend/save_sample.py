"""Renews the saved result behind "Try sample chat" (frontend/src/lib/sampleReview.json).

    python save_sample.py      (run from backend/, after any change to the rules or the sample chat)
"""

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app

SAVED = Path(__file__).parents[1] / "frontend/src/lib/sampleReview.json"

if __name__ == "__main__":
    saved = json.loads(SAVED.read_text("utf-8"))
    request, reply = saved["request"], saved["reply"]
    answers = [TestClient(app).post("/api/review", json=body).raise_for_status().json() for body in (request, {**request, "replies": [reply]})]
    saved = {"request": request, "review": answers[0], "reply": reply, "replied": answers[1]}
    SAVED.write_text(json.dumps(saved, ensure_ascii=False, indent=2) + "\n", "utf-8")
