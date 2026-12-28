"""Fake backend for building the screen. Knows only the sample chats in contract/fixtures.

    uvicorn app.mock:app --reload --port 8000      (run from backend/)

Any other text returns the vague-request sample, whatever was pasted. Never deploy this.
"""

import json
from pathlib import Path

from .api import ContractError, create_app
from .contract import ParseRequest, ParseResponse, ReviewRequest, ReviewResponse

FIXTURES = Path(__file__).parents[2] / "contract" / "fixtures"
SAMPLES = [json.loads(p.read_text("utf-8")) for p in sorted(FIXTURES.glob("*.json"))]
DEFAULT = next(s for s in SAMPLES if s["parse"]["format"] == "plain")


def _find(body: ParseRequest) -> dict:
    same = [s for s in SAMPLES if s["request"]["text"].strip() == body.text.strip()]
    return next((s for s in same if bool(s["request"]["replies"]) == bool(body.replies)), DEFAULT)


def parse(body: ParseRequest) -> ParseResponse:
    return ParseResponse.model_validate(_find(body)["parse"])


def review(body: ReviewRequest) -> ReviewResponse:
    sample = _find(body)
    names = [s["name"] for s in sample["parse"]["speakers"]]
    if body.client_speaker is None and len(names) >= 2:
        raise ContractError("client_required")
    if body.client_speaker is not None and body.client_speaker not in names:
        raise ContractError("unknown_client")
    return ReviewResponse.model_validate(sample["review"])


app = create_app(parse, review)
