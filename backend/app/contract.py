"""BriefReady contract v1: the only definition of what crosses the wire.

Python uses snake_case, JSON uses camelCase. The validators below are the last
line of the Evidence Lock: a response that breaks a rule cannot be built.
"""

import datetime as dt
import re
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator
from pydantic.alias_generators import to_camel

CONTRACT_VERSION = "1.2.0"
MAX_TEXT = 20_000
MAX_REPLY = 5_000
MAX_REPLIES = 10
MAX_QUESTIONS = 5

DecisionKey = Literal[
    "pages_features",
    "content",
    "deadline",
    "domain_hosting",
    "budget",
    "approval_revisions",
]
# Fixed order, used in every response.
DECISIONS: dict[str, str] = {
    "pages_features": "Pages and features",
    "content": "Who supplies the content",
    "deadline": "Deadline",
    "domain_hosting": "Domain and hosting",
    "budget": "Budget and what it covers",
    "approval_revisions": "Approval and revisions",
}
# These items are in every review, as "missing" if nobody mentioned them.
REQUIRED_ITEMS: dict[str, str] = {
    "pages.list": "pages_features",
    "content.text": "content",
    "content.images": "content",
    "deadline.date": "deadline",
    "domain.name": "domain_hosting",
    "hosting.provider": "domain_hosting",
    "budget.amount": "budget",
    "budget.includes": "budget",
    "approval.person": "approval_revisions",
    "revisions.count": "approval_revisions",
}
# These appear only when the chat mentions them. The slug is lower_snake_case.
OPTIONAL_ITEM_PREFIXES: dict[str, str | None] = {
    "feature.": "pages_features",
    "project.": None,
    "style.": None,
    "other.": None,
}

Status = Literal["confirmed", "unclear", "missing"]
ReasonCode = Literal[
    # confirmed
    "client_said",
    "client_agreed",
    # unclear
    "not_client",
    "soft_reply",
    "vague_wording",
    "ambiguous_date",
    "range_given",
    "only_asked",
    "details_missing",
    "contradiction",
    # missing
    "not_mentioned",
]
CONFIRMED_REASONS = {"client_said", "client_agreed"}

ItemId = Annotated[str, Field(pattern=r"^[a-z]+\.[a-z0-9_]+$")]
NonEmpty = Annotated[str, Field(min_length=1)]


class Wire(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        validate_by_name=True,
        validate_by_alias=True,
        serialize_by_alias=True,
        extra="forbid",
    )


def utf16_len(text: str) -> int:
    return len(text.encode("utf-16-le", "surrogatepass")) // 2


def utf16_slice(text: str, start: int, end: int) -> str:
    """Same result as JavaScript's text.slice(start, end)."""
    raw = text.encode("utf-16-le", "surrogatepass")
    return raw[start * 2 : end * 2].decode("utf-16-le", "surrogatepass")


# ---------- shared pieces ----------


class Span(Wire):
    """An exact piece of one message. Offsets are UTF-16 code units."""

    message_id: str
    start: int = Field(ge=0)
    end: int = Field(gt=0)
    quote: NonEmpty

    @classmethod
    def find(cls, message_id: str, text: str, quote: str, occurrence_from: int = 0, **extra):
        """Build a span from a word-for-word quote. Raises ValueError if absent."""
        at = text.index(quote, occurrence_from)
        start = utf16_len(text[:at])
        return cls(
            message_id=message_id, start=start, end=start + utf16_len(quote), quote=quote, **extra
        )


class ParsedMessage(Wire):
    id: str = Field(description="m1, m2… for the chat; r1.1, r1.2, r2.1… for replies")
    speaker: str | None = Field(description="Name as written in the chat, or null if none")
    date: Annotated[str, Field(pattern=r"^\d{4}-\d{2}-\d{2}$")] | None
    time: Annotated[str, Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")] | None = Field(
        description="24-hour HH:MM from the WhatsApp header, or null"
    )
    text: str = Field(description="Message body word for word, without the date and name header")
    system: bool = Field(description="A WhatsApp notice such as '<Media omitted>', not speech")


class Message(ParsedMessage):
    role: Literal["client", "other", "system"]


# ---------- POST /api/parse ----------


class ParseRequest(Wire):
    text: str = Field(max_length=MAX_TEXT)
    replies: list[Annotated[str, Field(max_length=MAX_REPLY)]] = Field(
        default_factory=list, max_length=MAX_REPLIES
    )


class Speaker(Wire):
    name: str
    message_count: int = Field(ge=1, description="Voice notes and photos count too")


class ParseResponse(Wire):
    format: Literal["whatsapp", "labelled", "plain"]
    messages: list[ParsedMessage] = Field(min_length=1)
    speakers: list[Speaker] = Field(description="In order of first appearance; [] for plain text")
    needs_client_choice: bool = Field(description="True exactly when there are 2+ speakers")

    @model_validator(mode="after")
    def _check(self):
        _unique([m.id for m in self.messages], "message id")
        if self.needs_client_choice != (len(self.speakers) >= 2):
            raise ValueError("needsClientChoice must be true exactly when there are 2+ speakers")
        return self


# ---------- POST /api/review ----------


class ReviewRequest(ParseRequest):
    client_speaker: str | None = Field(
        default=None, description="A name from speakers. Required when needsClientChoice is true"
    )
    chat_date: dt.date | None = Field(
        default=None,
        description="The day of the chat, from the user. Used for chat messages with no date of "
        "their own, never for replies, which were sent later",
    )
    use_ai: bool = False


class Reason(Wire):
    code: ReasonCode
    text: NonEmpty = Field(description="One plain-English sentence, ready to show")


class Item(Wire):
    id: ItemId
    decision: DecisionKey | None = Field(description="null: useful, but does not affect the price")
    label: NonEmpty
    status: Status
    value: NonEmpty | None = Field(description="Set only when confirmed. null shows 'To be confirmed'")
    excluded: bool = Field(description="The client clearly said they do NOT want this")
    evidence: list[Span]
    reason: Reason

    @model_validator(mode="after")
    def _check(self):
        if self.id in REQUIRED_ITEMS:
            expected = REQUIRED_ITEMS[self.id]
        else:
            prefix = self.id.split(".")[0] + "."
            if prefix not in OPTIONAL_ITEM_PREFIXES:
                raise ValueError(f"unknown item id {self.id}")
            expected = OPTIONAL_ITEM_PREFIXES[prefix]
        if self.decision != expected:
            raise ValueError(f"{self.id} belongs to decision {expected}")
        code = self.reason.code
        if self.status == "confirmed":
            ok = self.value and self.evidence and code in CONFIRMED_REASONS
        elif self.status == "missing":
            ok = self.value is None and not self.evidence and code == "not_mentioned"
        else:
            ok = (
                self.value is None
                and self.evidence
                and code not in CONFIRMED_REASONS | {"not_mentioned"}
            )
        if not ok:
            raise ValueError(f"{self.id}: value, evidence or reason does not fit '{self.status}'")
        if self.excluded and self.status != "confirmed":
            raise ValueError(f"{self.id}: only a confirmed item can be excluded")
        return self


class Decision(Wire):
    key: DecisionKey
    label: str
    settled: bool = Field(description="True when every item of this decision is confirmed")
    item_ids: list[str]


class Readiness(Wire):
    settled: int = Field(ge=0, le=6)
    total: Literal[6]
    status: Literal["ask_first", "ready_to_quote"]


class Deliverable(Wire):
    id: Annotated[str, Field(pattern=r"^d\.[a-z]+\.[a-z0-9_]+(\.[a-z0-9_]+)?$")]
    item_id: str
    text: NonEmpty


class QuestionText(Wire):
    en: NonEmpty
    hinglish: NonEmpty


class Question(Wire):
    id: str = Field(description="'q.' + itemIds[0]")
    item_ids: list[str] = Field(min_length=1, description="Open items this question would settle")
    text: QuestionText


class RiskyPhrase(Span):
    meaning: NonEmpty = Field(description="Why the phrase is risky, in one sentence")


class Unread(Wire):
    """A message the rules could not read. It may hold a decision, so the user must check it."""

    message_id: str
    kind: Literal["voice", "photo", "video", "document", "media", "deleted", "script"] = Field(
        description="media: WhatsApp did not say what it was. script: not written in English letters"
    )


class ReviewResponse(Wire):
    messages: list[Message] = Field(min_length=1)
    items: list[Item]
    decisions: list[Decision]
    readiness: Readiness
    deliverables: list[Deliverable]
    questions: list[Question] = Field(
        max_length=MAX_QUESTIONS, description="Most important first; show in this order"
    )
    risky_phrases: list[RiskyPhrase]
    unread: list[Unread] = Field(description="In chat order. Never evidence, and never guessed at")
    ai: Literal["off", "used", "failed"] = Field(
        description="failed: AI was asked for but the result is from rules only"
    )

    @model_validator(mode="after")
    def _check(self):
        messages = {m.id: m for m in self.messages}
        items = {i.id: i for i in self.items}
        _unique([m.id for m in self.messages], "message id")
        _unique([i.id for i in self.items], "item id")
        _unique([d.id for d in self.deliverables], "deliverable id")
        _unique([q.id for q in self.questions], "question id")

        absent = REQUIRED_ITEMS.keys() - items.keys()
        if absent:
            raise ValueError(f"required items absent: {sorted(absent)}")

        for span in [e for i in self.items for e in i.evidence] + list(self.risky_phrases):
            message = messages.get(span.message_id)
            if not message or utf16_slice(message.text, span.start, span.end) != span.quote:
                raise ValueError(f"quote is not in message {span.message_id}: {span.quote!r}")
        if any(u.message_id not in messages for u in self.unread):
            raise ValueError("unread points to a message that is not there")
        for item in self.items:
            roles = {messages[e.message_id].role for e in item.evidence}
            if item.status == "confirmed" and "client" not in roles:
                raise ValueError(f"{item.id}: confirmed without a client quote")
            if "system" in roles:
                raise ValueError(f"{item.id}: a system notice is not evidence")

        if [d.key for d in self.decisions] != list(DECISIONS):
            raise ValueError("decisions must be the six keys in fixed order")
        for d in self.decisions:
            own = [i for i in self.items if i.decision == d.key]
            if d.item_ids != [i.id for i in own]:
                raise ValueError(f"{d.key}: itemIds must match items, in the same order")
            if d.settled != all(i.status == "confirmed" for i in own):
                raise ValueError(f"{d.key}: settled does not match its items")
        settled = sum(d.settled for d in self.decisions)
        ready = "ready_to_quote" if settled == 6 else "ask_first"
        if (self.readiness.settled, self.readiness.status) != (settled, ready):
            raise ValueError("readiness does not match decisions")

        for d in self.deliverables:
            item = items.get(d.item_id)
            if not item or item.status != "confirmed" or item.excluded:
                raise ValueError(f"{d.id}: only confirmed, wanted items go on the checklist")
            if not re.match(re.escape(f"d.{d.item_id}") + r"(\.|$)", d.id):
                raise ValueError(f"{d.id}: id must start with d.{d.item_id}")
        for q in self.questions:
            if q.id != f"q.{q.item_ids[0]}":
                raise ValueError(f"{q.id}: id must be q.{q.item_ids[0]}")
            for item_id in q.item_ids:
                if item_id not in items or items[item_id].status == "confirmed":
                    raise ValueError(f"{q.id}: {item_id} is not an open item")
        if ready == "ask_first" and not self.questions:
            raise ValueError("ask_first needs at least one question")
        return self

    @classmethod
    def assemble(cls, *, messages, items, deliverables, questions, risky_phrases, unread=(), ai="off"):
        """Preferred constructor: derives decisions and readiness from the items."""
        decisions = []
        for key, label in DECISIONS.items():
            own = [i for i in items if i.decision == key]
            decisions.append(
                Decision(
                    key=key,
                    label=label,
                    settled=all(i.status == "confirmed" for i in own),
                    item_ids=[i.id for i in own],
                )
            )
        settled = sum(d.settled for d in decisions)
        return cls(
            messages=messages,
            items=items,
            decisions=decisions,
            readiness=Readiness(
                settled=settled,
                total=6,
                status="ready_to_quote" if settled == 6 else "ask_first",
            ),
            deliverables=deliverables,
            questions=questions,
            risky_phrases=risky_phrases,
            unread=list(unread),
            ai=ai,
        )


# ---------- GET /api/health and errors ----------


class HealthResponse(Wire):
    status: Literal["ok"]
    contract_version: str
    ai_available: bool = Field(description="False hides the AI switch")


ErrorCode = Literal[
    "empty_text",
    "text_too_long",
    "client_required",
    "unknown_client",
    "invalid_request",
    "not_found",
    "internal_error",
]


class ErrorBody(Wire):
    code: ErrorCode
    message: NonEmpty = Field(description="Safe to show to the user")


class ErrorResponse(Wire):
    error: ErrorBody


def _unique(values: list[str], what: str) -> None:
    if len(values) != len(set(values)):
        raise ValueError(f"duplicate {what}")
