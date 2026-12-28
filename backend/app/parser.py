"""Splits pasted text into messages. WhatsApp exports, 'Name: text' chats, or plain text."""

import re
from dataclasses import dataclass, replace
from datetime import date

from .contract import ParsedMessage, ParseRequest, ParseResponse, Speaker

_INVISIBLE = "\u200e\u200f\u202a\u202b\u202c\ufeff"
_I = f"[{_INVISIBLE}]*"
_DATE = r"(?P<d>\d{1,4}[/.\-]\d{1,2}[/.\-]\d{1,4})"
_TIME = r"(?P<h>\d{1,2})[:.](?P<min>\d{2})(?:[:.]\d{2})?(?:\s*(?P<ap>[ap])\.?\s?m\.?)?"
_HEADERS = [
    re.compile(rf"^{_I}{_DATE},?\s+{_TIME}\s+[-–]\s+(?P<rest>.*)$", re.I),  # Android export
    re.compile(rf"^{_I}\[{_DATE},?\s+{_TIME}\]\s*(?P<rest>.*)$", re.I),  # iPhone export
    re.compile(rf"^{_I}\[{_TIME},?\s+{_DATE}\]\s*(?P<rest>.*)$", re.I),  # WhatsApp Web copy
]
_NAME = re.compile(rf"^{_I}(?P<name>[^:\n]{{1,60}}?){_I}:(?:\s+|$)(?P<text>.*)$")
_LABEL = re.compile(r"^\s*(?P<name>\+?[\w][\w .'&()\-]{0,39}?)\s*:\s+(?P<text>\S.*)$")
_NOTICE = re.compile(
    rf"^{_I}(?:<.{{0,30}}omitted>|(?:image|photo|video|video note|audio|sticker|gif|document|contact card) omitted"
    r"|this message was deleted\.?|you deleted this message\.?|missed (?:voice|video) call.*"
    r"|messages and calls are end-to-end encrypted.*|null)\s*$",
    re.I,
)
# An attachment on the first line. Words under it are the caption, which is speech.
_FILE = r"[^\n<>:]{1,120}\.[a-z0-9]{2,5}"
_ATTACHED = re.compile(
    rf"^{_I}(?:{_FILE} \((?:file attached|archivo adjunto)\)|<attached: {_FILE}>"
    r"|[\W_]*(?:voice (?:note|message|msg)|audio (?:note|message)|voice)[\W_]*(?:\d{1,2}:\d{2})?[\W_]*)$",
    re.I,
)
_EDITED = re.compile(rf"\s*{_I}<this message was edited>\s*$", re.I)
_KINDS = [
    ("deleted", re.compile(r"deleted (?:this )?message|message was deleted", re.I)),
    ("voice", re.compile(r"\bvoice (?:note|message|msg)|\baudio\b|\bvoice\b|\bPTT-|\.(?:opus|m4a|mp3|ogg|aac|amr)\b", re.I)),
    ("video", re.compile(r"\bvideo|\.(?:mp4|mov|3gp|mkv)\b", re.I)),
    ("photo", re.compile(r"\b(?:image|photo)\b|\.(?:jpe?g|png|heic)\b", re.I)),
    ("document", re.compile(r"\bdocument\b|\.(?:pdf|docx?|xlsx?|pptx?|txt|csv|zip)\b", re.I)),
    ("media", re.compile(r"\bmedia\b", re.I)),
]
_NOTHING_LOST = re.compile(r"sticker|\bgif\b|\.(?:webp|vcf)\b|missed (?:voice|video) call|contact card", re.I)


def unread_kind(notice: str) -> str | None:
    """What a WhatsApp notice hides from us. None when nothing was lost."""
    if not (_NOTICE.match(notice) or _ATTACHED.match(notice)) or _NOTHING_LOST.search(notice):
        return None
    return next((kind for kind, p in _KINDS if p.search(notice)), None)
_ROLE_WORDS = {"client", "customer", "me", "freelancer", "developer", "designer", "you", "owner"}
# "Budget: 10k" is a detail, not a person called Budget.
_FIELD_WORDS = set(
    """about address amount approval audience aim background booking brief budget business category
    changes chahiye city color colors colour colours company contact content cost date deadline
    delivery deliverables description design details domain duration email example examples feature
    features final finish goal goals home hosting hours idea images important includes info
    instructions items kaam language launch link links list location logo menu message mobile must
    name need needed needs note notes objective order overview page pages payment phone photos place
    platform price prices pricing problem product products project purpose reference references
    regards re requirement requirements revision revisions scope services shop site style subject
    summary task tasks text theme thanks time timeline timing title topic type url want website
    what when where who why work""".split()
)


@dataclass
class Row:
    speaker: str | None
    date: str | None
    time: str | None
    text: str
    system: bool


def _header(line: str):
    return next((m for h in _HEADERS if (m := h.match(line))), None)


def _iso_dates(raw: list[str]) -> dict[str, str | None]:
    """Day first, as in India, unless some date in the chat only works month first."""
    parts = {r: [int(p) for p in re.split(r"[/.\-]", r)] for r in raw}
    month_first = any(p[0] <= 31 and p[1] > 12 and p[0] <= 12 for p in parts.values())
    out = {}
    for r, (a, b, c) in parts.items():
        y, m, d = (a, b, c) if a > 31 else (c, a, b) if month_first else (c, b, a)
        try:
            out[r] = date(y + 2000 if y < 100 else y, m, d).isoformat()
        except ValueError:
            out[r] = None
    return out


def _clock(head: re.Match) -> str | None:
    """'10:05 pm' -> '22:05'"""
    hour, minute, half = int(head["h"]), int(head["min"]), (head["ap"] or "").lower()
    if half and 1 <= hour <= 12:
        hour = hour % 12 + (12 if half == "p" else 0)
    return f"{hour:02}:{minute:02}" if hour < 24 and minute < 60 else None


def _whatsapp(lines: list[str]) -> list[Row]:
    dates = _iso_dates([m["d"] for line in lines if (m := _header(line))])
    rows: list[Row] = []
    for line in lines:
        head = _header(line)
        if head:
            named = _NAME.match(head["rest"])
            if named:
                rows.append(Row(named["name"].strip(), dates[head["d"]], _clock(head), named["text"], False))
            else:
                rows.append(Row(None, dates[head["d"]], _clock(head), head["rest"], True))
        elif rows:
            rows[-1].text += "\n" + line
        elif line.strip():
            rows.append(Row(None, None, None, line, False))
    return rows


def _label(line: str):
    m = _LABEL.match(line)
    if not m:
        return None
    words = m["name"].lower().split()
    if len(words) > 4 or any(w.strip("()'.") in _FIELD_WORDS for w in words):
        return None
    if words[0].isdigit() and len(words) == 1:
        return None
    return m


def _labelled(lines: list[str], known: set[str]) -> list[Row] | None:
    names = [m["name"] for line in lines if (m := _label(line))]
    is_chat = (
        len(set(names)) >= 2
        or any(names.count(n) >= 2 for n in names)
        or any(n.lower() in _ROLE_WORDS or n in known for n in names)
    )
    if not is_chat:
        return None
    rows: list[Row] = []
    for line in lines:
        m = _label(line)
        if m:
            rows.append(Row(m["name"], None, None, m["text"], False))
        elif rows:
            rows[-1].text += "\n" + line
        elif line.strip():
            rows.append(Row(None, None, None, line, False))
    return rows


def split(text: str, known: set[str] = frozenset()) -> tuple[str, list[Row]]:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = text.split("\n")
    if any(_header(line) for line in lines):
        kind, rows = "whatsapp", _whatsapp(lines)
    elif rows := _labelled(lines, known):
        kind = "labelled"
    else:
        kind, rows = "plain", [Row(None, None, None, text, False)]
    out = []
    for row in rows:
        row.text = _EDITED.sub("", row.text).strip()
        first, _, caption = row.text.partition("\n")
        if not row.system and (_NOTICE.match(first) or _ATTACHED.match(first)):
            out.append(replace(row, text=first, system=True))
            row.text = caption.strip()
        out.append(row)
    return kind, [r for r in out if r.text]


@dataclass
class Chat:
    format: str
    messages: list[ParsedMessage]
    speakers: list[Speaker]
    # Ids of messages with no name that are still the client's own words.
    unnamed_client: set[str]


def read(body: ParseRequest) -> Chat:
    kind, rows = split(body.text)
    messages, unnamed = [], set()

    def add(prefix: str, rows: list[Row]):
        # Without any names, the whole paste is the client's. With names, a stray
        # line before the first one could be anybody's, so it is not.
        nobody_named = all(r.speaker is None for r in rows if not r.system)
        for n, r in enumerate(rows, 1):
            messages.append(
                ParsedMessage(
                    id=f"{prefix}{n}", speaker=r.speaker, date=r.date, time=r.time, text=r.text, system=r.system
                )
            )
            if nobody_named and not r.system:
                unnamed.add(f"{prefix}{n}")

    add("m", rows)
    known = {r.speaker for r in rows if r.speaker}
    for n, reply in enumerate(body.replies, 1):
        if reply.strip():
            add(f"r{n}.", split(reply, known)[1])

    counts: dict[str, int] = {}
    for m in messages:
        if m.speaker:
            counts[m.speaker] = counts.get(m.speaker, 0) + 1
    speakers = [Speaker(name=n, message_count=c) for n, c in counts.items()]
    return Chat(kind, messages, speakers, unnamed)


def parse(body: ParseRequest) -> ParseResponse:
    chat = read(body)
    return ParseResponse(
        format=chat.format,
        messages=chat.messages,
        speakers=chat.speakers,
        needs_client_choice=len(chat.speakers) >= 2,
    )
