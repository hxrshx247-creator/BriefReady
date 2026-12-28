import copy
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api import create_app
from app.contract import ReviewResponse
from app.mock import app, parse

ROOT = Path(__file__).parents[2]
FIXTURES = {p.stem: json.loads(p.read_text("utf-8")) for p in (ROOT / "contract/fixtures").glob("*.json")}
EXPECTED = {"vague-request": 0, "sweet-shop": 0, "sweet-shop-reply": 5, "coaching-ready": 6}
client = TestClient(app)


def test_every_sample_is_listed():
    assert FIXTURES.keys() == EXPECTED.keys()


@pytest.mark.parametrize("name", EXPECTED)
def test_samples_go_through_http_unchanged(name):
    f = FIXTURES[name]
    parsed = client.post("/api/parse", json={k: f["request"][k] for k in ("text", "replies")})
    reviewed = client.post("/api/review", json=f["request"])
    assert (parsed.status_code, reviewed.status_code) == (200, 200)
    assert parsed.json() == f["parse"]
    assert reviewed.json() == f["review"]
    assert reviewed.json()["readiness"]["settled"] == EXPECTED[name]
    # Both endpoints must number and split the messages the same way.
    stripped = [{k: v for k, v in m.items() if k != "role"} for m in f["review"]["messages"]]
    assert stripped == f["parse"]["messages"]


def test_openapi_file_is_current():
    assert json.loads((ROOT / "contract/openapi.json").read_text("utf-8")) == app.openapi()


def item(review, item_id):
    return next(i for i in review["items"] if i["id"] == item_id)


def made_up_quote(r):
    item(r, "pages.list")["evidence"][0]["quote"] = "five pages"


def freelancer_only(r):
    item(r, "pages.list")["evidence"] = item(r, "hosting.provider")["evidence"]


def confirmed_without_evidence(r):
    item(r, "pages.list")["evidence"] = []


def unclear_with_a_value(r):
    item(r, "budget.amount")["value"] = "₹10,000"


def required_item_left_out(r):
    r["items"] = [i for i in r["items"] if i["id"] != "domain.name"]


def wrong_count(r):
    r["readiness"]["settled"] = 1


def unclear_on_checklist(r):
    r["deliverables"].append(
        {"id": "d.feature.online_ordering", "itemId": "feature.online_ordering", "text": "Ordering"}
    )


def question_about_settled_item(r):
    r["questions"][0].update(id="q.pages.list", itemIds=["pages.list"])


def six_questions(r):
    r["questions"].append({**r["questions"][1], "id": "q.domain.name", "itemIds": ["domain.name"]})


@pytest.mark.parametrize(
    "damage",
    [
        made_up_quote,
        freelancer_only,
        confirmed_without_evidence,
        unclear_with_a_value,
        required_item_left_out,
        wrong_count,
        unclear_on_checklist,
        question_about_settled_item,
        six_questions,
    ],
)
def test_broken_review_is_rejected(damage):
    broken = copy.deepcopy(FIXTURES["sweet-shop"]["review"])
    ReviewResponse.model_validate(broken)
    damage(broken)
    with pytest.raises(ValidationError):
        ReviewResponse.model_validate(broken)


def test_refused_feature_cannot_be_a_deliverable():
    broken = copy.deepcopy(FIXTURES["sweet-shop-reply"]["review"])
    unclear_on_checklist(broken)
    with pytest.raises(ValidationError, match="wanted"):
        ReviewResponse.model_validate(broken)


CHAT = FIXTURES["sweet-shop"]["request"]["text"]


@pytest.mark.parametrize(
    "body, code",
    [
        ({"text": " \n"}, "empty_text"),
        ({"text": "a" * 20_001}, "text_too_long"),
        ({"text": "a", "replies": ["b" * 5_001]}, "text_too_long"),
        ({"text": CHAT}, "client_required"),
        ({"text": CHAT, "clientSpeaker": "Nobody"}, "unknown_client"),
        ({"txt": "typo"}, "invalid_request"),
    ],
)
def test_errors_share_one_shape(body, code):
    response = client.post("/api/review", json=body)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == code
    assert response.json()["error"]["message"]


def test_not_found_uses_the_same_shape():
    assert client.get("/api/nope").json()["error"]["code"] == "not_found"


def test_crash_is_readable_across_origins_and_never_logs_the_chat(capsys):
    def crash(_):
        raise RuntimeError("secret chat text")

    response = TestClient(create_app(parse, crash)).post(
        "/api/review", json={"text": "hello"}, headers={"Origin": "http://localhost:5173"}
    )
    assert response.status_code == 500
    assert response.json()["error"]["code"] == "internal_error"
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "secret" not in response.text + "".join(capsys.readouterr())
