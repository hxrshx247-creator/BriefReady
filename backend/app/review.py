"""Turns a chat into a brief: parse, find claims, run the checks, find gaps, ask questions."""

import re

from .api import ContractError
from .checks import Verdict, decide, with_client_answers
from .claims import EXCLUDED, Claim, clauses, find, is_question, mentions_topic, other_script
from .contract import (
    OPTIONAL_ITEM_PREFIXES, REQUIRED_ITEMS, Deliverable, Item, Message, Reason, ReviewRequest, ReviewResponse,
    RiskyPhrase, Span, Unread,
)  # fmt: skip
from .parser import read, unread_kind
from . import questions as ask
from .phrases import FEATURES, NEGATIVE, REFUSAL, RISKY, SOFT, TAKE_BACK, YES, rx

LABELS = {
    "project.type": "Project",
    "style.look": "Look and feel",
    "style.colours": "Colours",
    "pages.list": "Pages",
    **{f"feature.{slug}": label for slug, label, _ in FEATURES},
    "content.text": "Text, menu items and prices",
    "content.images": "Photos",
    "deadline.date": "Deadline",
    "domain.name": "Domain name",
    "hosting.provider": "Hosting",
    "budget.amount": "Budget",
    "budget.includes": "What the budget covers",
    "approval.person": "Final approval",
    "revisions.count": "Rounds of changes",
}
MAX_OTHER = 15

# What a freelancer's question is about, so a short answer such as "10k" can be placed.
ASKED = {
    "pages.list": rx(r"pages?"),
    "content.text": rx(r"text|content|menu items|matter|details"),
    "content.images": rx(r"photos?|images?|pics?|pictures?|content"),
    "deadline.date": rx(r"deadline|kab|when|date|by when|live|kitne din|timeline|delivery"),
    "domain.name": rx(r"domain"),
    "hosting.provider": rx(r"hosting"),
    "budget.amount": rx(r"budget|kitna (?:kharch|paisa|spend)|price range"),
    "budget.includes": rx(r"includ\w+"),
    "approval.person": rx(r"approv\w*|final (?:decision|kaun)"),
    "revisions.count": rx(r"revisions?|rounds?|changes?|corrections?"),
}


def _messages(body: ReviewRequest) -> list[Message]:
    chat = read(body)
    names = [s.name for s in chat.speakers]
    client = body.client_speaker
    if client is not None and client not in names:
        raise ContractError("unknown_client")
    if client is None and len(names) >= 2:
        raise ContractError("client_required")
    if client is None and names:
        client = names[0]

    def role(m):
        if m.system:
            return "system"
        return "client" if (m.speaker == client and client) or m.id in chat.unnamed_client else "other"

    out = [Message(**m.model_dump(), role=role(m)) for m in chat.messages]
    if body.chat_date:
        for m in out:
            if m.date is None and not m.id.startswith("r"):
                m.date = body.chat_date.isoformat()
    return out


_NUMBERED = re.compile(r"(?m)^[ \t]*(?:q(?:uestion)?\s*)?([1-5])[ \t]*[.):\-][ \t]*(?=\S)", re.I)


def _find_all(messages: list[Message], questions: list[list[str]]) -> list[Claim]:
    """questions: the item ids of each question a reply is answering; [] for the chat."""
    out: list[Claim] = []
    asked: set[str] = set()
    before: Message | None = None  # the message right before this one
    for m in messages:
        if m.role == "system":
            continue
        previous, before = before, m
        if m.role == "client" and (back := _take_back(m, previous, out)):
            out += back
            asked = set()
            continue
        if m.role == "other":
            asked = {
                item for c in clauses(m) if is_question(c) for item, p in ASKED.items() if p.search(c.text)
            }
            out += find(m, False, set())
            continue
        marks = list(_NUMBERED.finditer(m.text)) if questions else []
        if marks:
            # "1. 20 January  2. abhi nahi": each answer is read against its own question.
            # Blanking the rest with spaces keeps every quote position true.
            ends = [k.start() for k in marks[1:]] + [len(m.text)]
            pieces = [(0, marks[0].start(), set())] if marks[0].start() else []
            for k, end in zip(marks, ends):
                n = int(k[1]) - 1
                pieces.append((k.end(), end, set(questions[n]) if n < len(questions) else set()))
        else:
            pieces = [(0, len(m.text), asked | {i for q in questions for i in q})]
        for a, b, about in pieces:
            blank = re.sub(r"[^\n]", " ", m.text[:a]) + m.text[a:b]
            part = m.model_copy(update={"text": blank})
            found = find(part, True, about)
            out += found or _short_answer(part, a, b, about)
        asked = set()
    return out


def _take_back(m: Message, previous: Message | None, claims: list[Claim]) -> list[Claim]:
    """"Rehne do" on its own: find what it takes back, or say that it is not clear."""
    if not TAKE_BACK.match(m.text) or mentions_topic(m.text) or len(m.text.split()) > 8 or not previous:
        return []
    just_said = list(dict.fromkeys(c.item for c in claims if previous.id in {e[0] for e in c.evidence}))
    features = [i for i in just_said if i.startswith("feature.")]
    wanted = list(dict.fromkeys(c.item for c in claims if c.item.startswith("feature.") and c.value != EXCLUDED))
    if previous.role == "other" and just_said:
        if features or not wanted or any(is_question(c) for c in clauses(previous)):
            return []  # a plain answer to the freelancer, read in checks.py
        features = wanted[-1:]  # "3k extra lagega": the client drops what it was the price of
    elif not features and len(wanted) == 1:
        features = wanted
    said = m.text.strip()
    start = m.text.index(said)
    span = [(m.id, start, start + len(said))]
    if len(features) == 1:
        return [Claim(features[0], EXCLUDED, span)]
    why = f"“{said}” takes something back, but it does not say what."
    if features or just_said:
        return [Claim(i, None, span, "details_missing", why) for i in features or just_said]
    return [Claim(f"other.taken_back_{m.id.replace('.', '_')}", None, span, "details_missing", why)]


def _unread(messages: list[Message]) -> list[Unread]:
    out = []
    for m in messages:
        kind = unread_kind(m.text) if m.role == "system" else "script" if other_script(m.text) else None
        if kind:
            out.append(Unread(message_id=m.id, kind=kind))
    return out


def _short_answer(m: Message, a: int, b: int, about: set[str]) -> list[Claim]:
    """'2. abhi nahi' answers a question about one feature without naming it."""
    features = [i for i in about if i.startswith("feature.")]
    text = m.text[a:b].strip()
    if len(features) != 1 or len(about) != 1 or not text or len(text.split()) > 6:
        return []
    start = m.text.index(text, a)
    span = [(m.id, start, start + len(text))]
    if soft := SOFT.search(text):
        return [Claim(features[0], None, span, "soft_reply", f"“{soft[0]}” is not a yes.")]
    if REFUSAL.match(text) or NEGATIVE.search(text):
        return [Claim(features[0], EXCLUDED, span)]
    if YES.match(text) or rx(r"chahiye|abhi|now").search(text):
        return [Claim(features[0], "Included", span)]
    return []


def _label(item_id: str, quote: str) -> str:
    return LABELS.get(item_id) or (quote if len(quote) <= 60 else quote[:57].rstrip() + "…")


def _order(claims: list[Claim]) -> list[str]:
    seen = list(dict.fromkeys(c.item for c in claims))
    known = list(LABELS)
    others = [i for i in seen if i.startswith("other.")][:MAX_OTHER]
    return [i for i in known if i in seen or i in REQUIRED_ITEMS] + others


def _slug(text: str) -> str:
    return "_".join(re.findall(r"[a-z0-9]+", text.lower())) or "item"


def _deliverables(items: list[Item], verdicts: dict[str, Verdict]) -> list[Deliverable]:
    out = []
    for i in items:
        if i.status != "confirmed" or i.excluded:
            continue
        if i.id == "pages.list":
            names = verdicts[i.id].names
            for n in names:
                out.append(Deliverable(id=f"d.pages.list.{_slug(n)}", item_id=i.id, text=f"{n} page"))
            if not names:
                out.append(Deliverable(id="d.pages.list", item_id=i.id, text=i.value))
        elif i.id == "project.type":
            out.append(Deliverable(id="d.project.type", item_id=i.id, text=i.value))
        elif i.id.startswith("feature."):
            out.append(Deliverable(id=f"d.{i.id}", item_id=i.id, text=i.label))
    return out


def _risky(messages: list[Message]) -> list[RiskyPhrase]:
    out = []
    for m in messages:
        if m.role != "client":
            continue
        taken: list[tuple[int, int]] = []
        hits = sorted(
            ((k.start(), k.end(), meaning) for p, meaning in RISKY for k in p.finditer(m.text)),
            key=lambda h: (h[0], -h[1]),
        )
        for a, b, meaning in hits:
            if not any(a < y and x < b for x, y in taken):
                taken.append((a, b))
                out.append(RiskyPhrase.find(m.id, m.text, m.text[a:b], a, meaning=meaning))
    return out


def review(body: ReviewRequest) -> ReviewResponse:
    messages = _messages(body)
    by_id = {m.id: m for m in messages}

    # Read the chat first, then each reply against the questions this server gave before it.
    batches: dict[str, list[Message]] = {}
    for m in messages:
        batches.setdefault(m.id.split(".")[0] if m.id.startswith("r") else "chat", []).append(m)
    claims: list[Claim] = []
    so_far: list[Message] = []
    for name, batch in batches.items():
        questions = []
        if name != "chat" and so_far:
            questions = [q.item_ids for q in _build(so_far, by_id, claims).questions]
        claims = claims + _find_all(batch, questions)
        so_far += batch

    # No AI model is connected yet, so a request for one honestly reports "failed".
    return _build(messages, by_id, claims, ai="failed" if body.use_ai else "off")


def _build(messages, by_id, claims, ai="off") -> ReviewResponse:
    claims = with_client_answers(claims, messages)
    verdicts, items = {}, []
    for item_id in _order(claims):
        v = verdicts[item_id] = decide([c for c in claims if c.item == item_id], by_id)
        if v.status == "missing" and item_id not in REQUIRED_ITEMS:
            continue
        evidence = [Span.find(m, by_id[m].text, by_id[m].text[a:b], a) for m, a, b in v.evidence]
        items.append(
            Item(
                id=item_id,
                decision=REQUIRED_ITEMS.get(item_id) or OPTIONAL_ITEM_PREFIXES.get(item_id.split(".")[0] + "."),
                label=_label(item_id, evidence[0].quote if evidence else ""),
                status=v.status,
                value=v.value,
                excluded=v.excluded,
                evidence=evidence,
                reason=Reason(code=v.code, text=v.text),
            )
        )
    return ReviewResponse.assemble(
        messages=messages,
        items=items,
        deliverables=_deliverables(items, verdicts),
        questions=ask.build(items, messages),
        risky_phrases=_risky(messages),
        unread=_unread(messages),
        ai=ai,
    )
