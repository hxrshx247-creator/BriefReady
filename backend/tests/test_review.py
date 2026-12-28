"""The real rules, against the contract samples and the labelled chats in chats.json."""

import json
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import checks
from app.claims import Claim
from app.contract import ParseRequest, ReviewRequest
from app.main import app
from app.parser import parse
from app.review import review

ROOT = Path(__file__).parents[2]
SAMPLES = {p.stem: json.loads(p.read_text("utf-8")) for p in (ROOT / "contract/fixtures").glob("*.json")}
CHATS = json.loads((Path(__file__).parent / "chats.json").read_text("utf-8"))
SHOP = SAMPLES["sweet-shop"]["request"]
client = TestClient(app)


def run(text, client_speaker=None, replies=()):
    return review(ReviewRequest(text=text, client_speaker=client_speaker, replies=list(replies)))


def status(result, item_id):
    return next((i.status for i in result.items if i.id == item_id), "absent")


def value(result, item_id):
    return next((i.value for i in result.items if i.id == item_id), None)


@pytest.mark.parametrize("name", SAMPLES)
def test_real_server_matches_the_contract_sample(name):
    sample = SAMPLES[name]
    parsed = client.post("/api/parse", json={k: sample["request"][k] for k in ("text", "replies")})
    assert parsed.json() == sample["parse"]
    assert client.post("/api/review", json=sample["request"]).json() == sample["review"]


@pytest.mark.parametrize("chat", CHATS, ids=[c["name"] for c in CHATS])
def test_labelled_chat(chat):
    result = run(chat["text"], chat.get("client"), chat.get("replies", ()))
    assert {k: value(result, k) for k in chat["confirmed"]} == chat["confirmed"]
    assert {k: status(result, k) for k in chat["unclear"]} == dict.fromkeys(chat["unclear"], "unclear")
    assert {k: status(result, k) for k in chat["missing"]} == dict.fromkeys(chat["missing"], "missing")


# ---------- Evidence Lock: claims an AI model could make up ----------


def verdict(claim):
    messages = {m.id: m for m in run(SHOP["text"], "Ravi Sweets").messages}
    return checks.decide([claim], messages).status


@pytest.mark.parametrize(
    "claim, expected",
    [
        (Claim("pages.list", "5 pages", [("m9", 0, 10)]), "missing"),  # no such message
        (Claim("pages.list", "5 pages", [("m1", 0, 999)]), "missing"),  # no such text
        (Claim("pages.list", "5 pages", [("m1", 0, 34)]), "unclear"),  # the quote has no 5
        (Claim("hosting.provider", "Freelancer arranges it", [("m5", 0, 30)]), "unclear"),
        (Claim("budget.amount", "₹12,000", [("m6", 0, 12)]), "unclear"),
    ],
)
def test_made_up_claim_is_never_confirmed(claim, expected):
    assert verdict(claim) == expected


# ---------- replies ----------


def test_numbered_reply_is_read_against_the_questions_that_were_asked():
    reply = "1. 25 January tak live\n2. abhi nahi\n3. max 10k, domain hosting included\n4. main dunga\n5. main hi approve karunga, 2 baar changes"
    result = run(SHOP["text"], "Ravi Sweets", [reply])
    assert result.readiness.status == "ready_to_quote"
    assert value(result, "feature.online_ordering") == "Not included"
    assert value(result, "content.text") == "Client supplies them"
    assert value(result, "revisions.count") == "2 rounds"


def test_bare_yes_to_many_questions_settles_nothing():
    before, after = run(SHOP["text"], "Ravi Sweets"), run(SHOP["text"], "Ravi Sweets", ["haan"])
    assert before.readiness == after.readiness


def test_freelancer_line_inside_a_reply_is_not_the_client():
    result = run(SHOP["text"], "Ravi Sweets", ["Harsha: website 25 January tak live kar dunga"])
    assert status(result, "deadline.date") != "confirmed"


# ---------- the two rules added after Round 1 can be switched off ----------


def test_reply_settles_a_contradiction_only_when_the_rule_is_on(monkeypatch):
    chat = ("Client: 3 pages chahiye\nMe: ok\nClient: 5 pages kar do", "Client")
    assert status(run(*chat), "pages.list") == "unclear"
    assert value(run(*chat, ["5 pages final"]), "pages.list") == "5 pages"
    monkeypatch.setattr(checks, "REPLY_SETTLES_CONTRADICTION", False)
    assert status(run(*chat, ["5 pages final"]), "pages.list") == "unclear"


def test_clear_no_settles_only_when_the_rule_is_on(monkeypatch):
    assert value(run("Online ordering nahi chahiye"), "feature.online_ordering") == "Not included"
    monkeypatch.setattr(checks, "CLEAR_NO_SETTLES", False)
    assert status(run("Online ordering nahi chahiye"), "feature.online_ordering") == "unclear"


# ---------- things that once went wrong ----------


@pytest.mark.parametrize(
    "text, item_id",
    [
        ("My friend paid ₹8,000 for a 3 page website", "budget.amount"),
        ("My friend paid ₹8,000 for a 3 page website", "pages.list"),
        ("The site should have a page for wholesale buyers and must feel like my shop", "pages.list"),
        ("We have 10k followers", "budget.amount"),
        ("We don't need online ordering, booking or a gallery", "feature.booking"),
    ],
)
def test_not_confirmed(text, item_id):
    assert status(run(text), item_id) != "confirmed"


def test_whatsapp_iphone_export_with_notices():
    text = (
        "[12/01/26, 10:01:12 AM] Priya: Website chahiye\n[12/01/26, 10:02:00 AM] Priya: \u200eimage omitted\n"
        "[12/01/26, 10:07:00 AM] Arjun: Total 15000 final\n[12/01/26, 10:10:00 AM] Priya: Done"
    )
    result = run(text, "Priya")
    assert [m.role for m in result.messages] == ["client", "system", "other", "client"]
    assert result.messages[0].date == "2026-01-12"
    assert value(result, "budget.amount") == "₹15,000 fixed"


def test_message_in_another_script_is_flagged_not_ignored():
    result = run("मुझे वेबसाइट चाहिए")
    assert [i.id for i in result.items if i.status == "unclear"] == ["other.unread_m1"]


def test_longest_input_is_quick():
    started = time.perf_counter()
    run("a, " * 6_600, replies=["1. haan"] * 10)
    run("1" * 20_000)
    assert time.perf_counter() - started < 6


# ---------- dates and times ----------


@pytest.mark.parametrize(
    "stamp, expected",
    [
        ("12/01/26, 10:05 pm - Asha: hi", "22:05"),
        ("12/01/26, 12:07 am - Asha: hi", "00:07"),
        ("12/01/26, 12:07\u202fPM - Asha: hi", "12:07"),
        ("12/01/2026, 21:30 - Asha: hi", "21:30"),
        ("[12/01/26, 9:05:59 AM] Asha: hi", "09:05"),
        ("[10:00 am, 12/01/2026] Asha: hi", "10:00"),
        ("12/01/26, 25:99 - Asha: hi", None),
        ("Asha: hi\nMe: hello", None),
    ],
)
def test_time_is_read_from_the_header(stamp, expected):
    assert run(stamp, "Asha").messages[0].time == expected


def budget(*lines, replies=()):
    result = run("\n".join(f"Asha: {line}" if ":" not in line else line for line in lines), "Asha", replies)
    question = next((q.text for q in result.questions if "budget.amount" in q.item_ids), None)
    return next(i for i in result.items if i.id == "budget.amount"), question


def test_an_amount_outside_an_earlier_range_is_a_contradiction():
    item, question = budget("Budget 8-10k", "Me: ok", "Budget 7k se zyada nahi")
    assert (item.status, item.reason.code) == ("unclear", "contradiction")
    assert [e.quote for e in item.evidence] == ["Budget 8-10k", "Budget 7k se zyada nahi"]
    assert "“8-10k”" in question.en and "“7k”" in question.en
    assert "“8-10k”" in question.hinglish and "“7k”" in question.hinglish


def test_the_later_range_contradicts_too():
    item, _ = budget("Budget 15,000 final", "Me: ok", "Budget 8-10k")
    assert item.status == "unclear"


@pytest.mark.parametrize("later", ["Budget 9k final", "Budget 10k max", "Budget 8,000 fixed"])
def test_an_amount_inside_the_range_settles_it(later):
    item, _ = budget("Budget 8-10k", "Me: ok", later)
    assert item.status == "confirmed"


def test_a_reply_still_settles_an_earlier_range():
    item, _ = budget("Budget 8-10k", "Me: ok", replies=["Budget 7k final"])
    assert item.status == "confirmed"


def test_two_firm_amounts_are_both_named_in_the_question():
    item, question = budget("Budget 10,000 hai", "Me: ok", "Budget 7,000 se zyada nahi")
    assert item.reason.code == "contradiction"
    assert "“10,000”" in question.en and "“7,000”" in question.en


def test_the_saved_sample_matches_the_real_rules():
    """The page opens this copy when the server does not answer. To renew it: python save_sample.py"""
    saved = json.loads((ROOT / "frontend/src/lib/sampleReview.json").read_text("utf-8"))
    assert client.post("/api/review", json=saved["request"]).json() == saved["review"]
    replied = client.post("/api/review", json={**saved["request"], "replies": [saved["reply"]]}).json()
    assert replied == saved["replied"]
    assert replied["readiness"]["settled"] == 5


def deadline_question(result):
    return next(q.text.en for q in result.questions if q.id == "q.deadline.date")


def test_chat_date_only_fills_gaps_and_only_changes_the_question():
    body = {"text": "Kal tak website chahiye", "chatDate": "2026-12-31"}
    dated = review(ReviewRequest.model_validate(body))
    assert dated.messages[0].date == "2026-12-31"
    assert "1 January" in deadline_question(dated)
    assert status(dated, "deadline.date") == "unclear"

    own_date = review(ReviewRequest.model_validate({**SHOP, "chatDate": "2026-06-01"}))
    assert "13 January" in deadline_question(own_date)

    late = review(ReviewRequest.model_validate({"text": "Website chahiye", "replies": ["kal tak"], "chatDate": "2026-12-31"}))
    assert late.messages[-1].date is None
    assert "January" not in deadline_question(late)


def test_impossible_chat_date_is_refused():
    response = client.post("/api/review", json={"text": "hi", "chatDate": "2026-02-31"})
    assert (response.status_code, response.json()["error"]["code"]) == (422, "invalid_request")


def notes(lines):
    return "\n".join(f"12/02/26, 5:0{i} pm - {line}" for i, line in enumerate(lines, 1))


def test_what_could_not_be_read_is_listed():
    text = notes([
        "Asha: <Media omitted>", "Asha: PTT-20260212-WA0007.opus (file attached)", "Asha: IMG-1.jpg (file attached)\nHome aur menu page chahiye",
        "Asha: This message was deleted", "Asha: Missed voice call", "Asha: sticker omitted", "Harsha: ok", "Asha: वेबसाइट मार्च तक चाहिए",
    ])  # fmt: skip
    result = run(text, "Asha")
    assert [(u.message_id, u.kind) for u in result.unread] == [
        ("m1", "media"), ("m2", "voice"), ("m3", "photo"), ("m5", "deleted"), ("m9", "script"),
    ]  # fmt: skip
    assert value(result, "pages.list") == "Home, Menu"  # the caption is still read
    assert status(result, "budget.amount") == "missing"


def test_a_client_who_only_sent_voice_notes_can_still_be_picked():
    text = notes(["Asha: <Media omitted>", "Harsha: Dekha, thanks"])
    assert [s.name for s in parse(ParseRequest(text=text)).speakers] == ["Asha", "Harsha"]
    assert run(text, "Asha").readiness.settled == 0


def test_take_back_shows_both_answers():
    text = "Client: haan, online ordering chahiye\nMe: Ok\nClient: rehne do"
    result = run(text, "Client")
    item = next(i for i in result.items if i.id == "feature.online_ordering")
    assert (item.status, item.reason.code) == ("unclear", "contradiction")
    assert [e.quote for e in item.evidence] == ["online ordering chahiye", "rehne do"]
    assert "“rehne do”" in next(q for q in result.questions if item.id in q.item_ids).text.en
    assert value(run(text, "Client", ["1. 5 March\n2. Online ordering nahi chahiye"]), item.id) == "Not included"


def test_take_back_without_a_target_is_not_guessed():
    text = "Client: Blog aur online booking chahiye, live chat chahiye\nMe: Ok\nMe: Noted\nClient: rehne do"
    result = run(text, "Client")
    assert not [i for i in result.items if i.excluded]
    assert any(i.id.startswith("other.taken_back") for i in result.items)


@pytest.mark.parametrize("words", ["Our budget is $1500", "Budget 500 USD", "budget 1200 euros", "Budget £2,000", "tight $150 budget"])
def test_other_money_never_becomes_rupees(words):
    result = run(words)
    assert status(result, "budget.amount") == "unclear"
