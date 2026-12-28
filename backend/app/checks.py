"""The five checks. A claim becomes Confirmed only by passing all of them here,
whether it came from the rules or, later, from an AI model.

1. The quote is in the chat, word for word.
2. The client said it, or clearly said yes to it.
3. The numbers and dates in the value are in the quote.
4. The wording is firm.
5. Nothing else in the chat contradicts it.
"""

import re
from dataclasses import dataclass, field, replace

from .claims import AMOUNT, EXCLUDED, Claim, clauses, mentions_topic, rupees
from .contract import Message
from .phrases import BUT, EITHER_OR, NUMBER_WORDS, REFUSAL, SOFT, WEAK_YES, YES

# Two rules that go beyond the Round 1 plan. Set either to False to switch it off.
CLEAR_NO_SETTLES = True  # "Online ordering nahi chahiye" is settled as "Not included"
REPLY_SETTLES_CONTRADICTION = True  # a firm later reply replaces what was said before it


@dataclass
class Verdict:
    status: str
    value: str | None = None
    evidence: list[tuple[str, int, int]] = field(default_factory=list)
    code: str = "not_mentioned"
    text: str = "Not found in the chat."
    names: list[str] = field(default_factory=list)

    @property
    def excluded(self) -> bool:
        return self.status == "confirmed" and self.value == EXCLUDED


# ---------- check 1 ----------


def quote_exists(claim: Claim, messages: dict[str, Message]) -> bool:
    return bool(claim.evidence) and all(
        mid in messages
        and messages[mid].role != "system"
        and 0 <= a < b <= len(messages[mid].text)
        for mid, a, b in claim.evidence
    )


# ---------- check 2: did the client agree to what somebody else said? ----------


def with_client_answers(claims: list[Claim], messages: list[Message]) -> list[Claim]:
    """Attach the client's next message to a freelancer's claim it answers."""
    speech = [m for m in messages if m.role != "system"]
    follows = {a.id: b for a, b in zip(speech, speech[1:]) if a.role == "other" and b.role == "client"}
    out = []
    for c in claims:
        mid = c.evidence[0][0]
        answer = follows.get(mid)
        if answer is None:
            out.append(c)
            continue
        own = any(o.item == c.item and o.evidence[0][0] == answer.id for o in claims)
        first = clauses(answer)[0] if clauses(answer) else None
        text = first.text if first else answer.text
        a, b = (first.start, first.end) if first else (0, len(answer.text))
        if len(answer.text) <= 40:
            a, b = 0, len(answer.text)
        reply = (answer.id, a, b)
        original = next(m for m in speech if m.id == mid).text
        offer = original[c.evidence[0][1] : c.evidence[0][2]]
        head = " ".join(answer.text.split()[:12])
        if own:
            out.append(c)
        elif SOFT.search(text) and not mentions_topic(text):
            soft = SOFT.search(text)[0]
            out.append(replace(c, evidence=[*c.evidence, reply], problem="soft_reply",
                               why=f"The client only said “{soft}”. That is not a yes."))  # fmt: skip
        elif REFUSAL.match(answer.text) and c.item.startswith("feature."):
            out.append(replace(c, value=EXCLUDED, evidence=[*c.evidence, reply], agreed=True))
        elif REFUSAL.match(answer.text):
            out.append(replace(c, evidence=[*c.evidence, reply], problem="not_client", why="The client said no to this."))
        elif YES.match(answer.text) and not BUT.search(head) and "?" not in head:
            if EITHER_OR.search(offer):
                out.append(replace(c, evidence=[*c.evidence, reply], problem="details_missing",
                                   why="The client said yes to an either-or question, so the choice is not clear."))  # fmt: skip
            else:
                out.append(replace(c, evidence=[*c.evidence, reply], agreed=c.problem is None))
        elif WEAK_YES.match(answer.text):
            weak = WEAK_YES.match(answer.text)[0].strip()
            out.append(replace(c, evidence=[*c.evidence, reply], problem=c.problem or "soft_reply",
                               why=c.why or f"“{weak}” may only mean the client read it. Ask for a clear yes."))  # fmt: skip
        else:
            out.append(c)
    return out


# ---------- check 3 ----------

_FIGURE = re.compile(r"\d[\d,]*")
_SCALED = re.compile(r"(?<!\d)(\d[\d,]{0,12}(?:\.\d{1,4})?)(?!\d)\s*(?:st|nd|rd|th|(k|thousand|haza+r|lakhs?|lacs?))?\b", re.I)


def details_in_quote(value: str, quote: str) -> bool:
    numbers = set()
    for number, unit in _SCALED.findall(quote):
        plain = rupees(number, None)
        numbers |= {plain, rupees(number, unit or None)}
        if plain < 100:
            numbers.add(plain + 2000)  # 20/02/27
    numbers |= {n for w, n in NUMBER_WORDS.items() if re.search(rf"\b{w}\b", quote, re.I)}
    if any(rupees(n, None) not in numbers for n in _FIGURE.findall(value)):
        return False
    for month in re.findall(r"\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\b", value):
        if month[:3].lower() not in quote.lower() and not re.search(r"\d[/.-]\d", quote):
            return False
    return True


# ---------- checks 1 to 4 for one claim ----------


def firm(claim: Claim, messages: dict[str, Message]) -> Claim | None:
    """None: dropped. problem set: Unclear. problem None: may be Confirmed."""
    if not quote_exists(claim, messages):
        return None
    if claim.problem:
        return claim
    if messages[claim.evidence[0][0]].role != "client" and not claim.agreed:
        return replace(claim, problem="not_client", why="Only the freelancer said this. The client has not agreed.")
    if claim.value is None:
        return replace(claim, problem="details_missing", why="The words do not settle this.")
    quotes = " ".join(messages[m].text[a:b] for m, a, b in claim.evidence)
    if not details_in_quote(claim.value, quotes):
        return replace(claim, value=None, problem="details_missing", why="The details are not in the client's words.")
    if claim.value == EXCLUDED and not CLEAR_NO_SETTLES:
        return replace(claim, problem="details_missing", why="The client said no to this for now.")
    return claim


# ---------- check 5 ----------


def _source(claim: Claim) -> str:
    """'m' for the chat, 'r1', 'r2' for each reply."""
    return claim.evidence[-1][0].split(".")[0] if claim.evidence[-1][0].startswith("r") else "m"


def _unique(spans: list) -> list:
    return list(dict.fromkeys(spans))


def _pages(firm_claims: list[Claim]) -> Claim | str:
    """Page lists add up ('gallery page bhi'); different totals contradict."""
    names, seen = [], set()
    for c in firm_claims:
        for n in c.names:
            if n.lower() not in seen:
                seen.add(n.lower())
                names.append(n)
    counts = {c.count for c in firm_claims if c.count}
    if len(counts) > 1:
        return "contradiction"
    count = next(iter(counts), None)
    if count and names and count != len(names):
        return "count"
    last = firm_claims[-1]
    return replace(last, value=", ".join(names) or last.value, names=names,
                   evidence=_unique([e for c in firm_claims for e in c.evidence]))  # fmt: skip


def _range(claim: Claim, messages: dict[str, Message]) -> tuple[int, int] | None:
    """The two ends of "8-10k"."""
    for mid, a, b in claim.evidence:
        m = next((m for m in AMOUNT.finditer(messages[mid].text[a:b]) if m["b"]), None)
        if m:
            unit = m["kb"] or m["ka"]
            low, high = sorted((rupees(m["a"], m["ka"] or unit), rupees(m["b"], unit)))
            return low, high
    return None


def _outside_range(final: Claim, checked: list[Claim], messages: dict[str, Message]) -> Claim | None:
    """The client's own range from the same chat that the final amount does not fit."""
    amount = _FIGURE.search(final.value or "")
    if final.item != "budget.amount" or not amount:
        return None
    for c in checked:
        ends = c.problem == "range_given" and messages[c.evidence[-1][0]].role == "client" and _range(c, messages)
        if not ends or (REPLY_SETTLES_CONTRADICTION and _source(c) != _source(final)):
            continue
        if not ends[0] <= rupees(amount[0], None) <= ends[1]:
            return c
    return None


def _unclear(claims: list[Claim], code: str, text: str) -> Verdict:
    return Verdict("unclear", None, _unique([e for c in claims for e in c.evidence])[:6], code, text)


def decide(claims: list[Claim], messages: dict[str, Message]) -> Verdict:
    """One item, its claims in chat order."""
    checked = [c for c in (firm(c, messages) for c in claims) if c]
    if not checked:
        return Verdict("missing")
    settled = [c for c in checked if c.problem is None]
    if not settled:
        # The client's own unclear words say more than a freelancer's idea.
        own = [c for c in checked if messages[c.evidence[-1][0]].role == "client"]
        best = own[-1] if own else checked[-1]
        same = [c for c in (own or checked) if c.problem == best.problem and c.why and best.item == "style.look"] or [best]
        return _unclear(same, best.problem, best.why)

    if REPLY_SETTLES_CONTRADICTION:
        latest = _source(settled[-1])
        group = [c for c in settled if _source(c) == latest]
    else:
        group = settled
    if settled[0].item == "pages.list":
        merged = _pages(group)
        if merged == "contradiction":
            return _unclear(group, "contradiction", "The client gave different numbers of pages.")
        if merged == "count":
            return _unclear(group, "details_missing", "The number of pages does not match the pages named.")
        final = merged
    else:
        if len({c.value for c in group}) > 1:
            return _unclear(group, "contradiction", "The client said two different things about this.")
        final = replace(group[-1], evidence=_unique([e for c in group for e in c.evidence]))
        if clash := _outside_range(final, checked, messages):
            both = sorted([clash, group[-1]], key=checked.index)
            return _unclear(both, "contradiction", "The client said two different things about this.")

    # Doubt raised by the client after the firm words reopens the point.
    after = checked[max(i for i, c in enumerate(checked) if c.problem is None) + 1 :]
    doubts = [c for c in after if messages[c.evidence[-1][0]].role == "client"
              and not (c.problem == "only_asked" and c.value == final.value)
              and c.evidence[-1][0] != final.evidence[-1][0]]  # fmt: skip
    if doubts:
        return _unclear([group[-1], doubts[-1]], doubts[-1].problem, f"This looked settled, but then: {doubts[-1].why}")

    if final.agreed:
        code, text = "client_agreed", "The freelancer raised this and the client gave a clear answer."
    elif final.value == EXCLUDED:
        code, text = "client_said", "The client clearly said no to this."
    else:
        code, text = "client_said", "The client said this clearly."
    return Verdict("confirmed", final.value, final.evidence[:6], code, text, final.names)
