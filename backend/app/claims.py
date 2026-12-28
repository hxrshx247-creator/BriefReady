"""Finds claims: 'this message says that about this item'. Nothing here is Confirmed yet.
checks.py decides that."""

import re
from dataclasses import dataclass, field, replace
from datetime import date, timedelta

from .contract import ParsedMessage
from .phrases import (
    ANCHOR_PAGES, DEMAND, FEATURES, I_WORDS, MONTH, MONTHS, NEGATIVE, NUM, NUMBER_WORDS, PAGE_NAMES,
    QUESTION_WORD, REQUEST_QUESTION, RISKY, SOFT, STYLE_MEANINGS, VERB, YOU_WORDS, rx,
)  # fmt: skip

EXCLUDED = "Not included"


@dataclass
class Claim:
    item: str
    value: str | None  # None when the words name the topic but settle nothing
    evidence: list[tuple[str, int, int]]  # message id, start, end in Python positions
    problem: str | None = None  # a ReasonCode when the wording itself is not firm
    why: str | None = None  # the sentence for the user, when there is a specific one
    agreed: bool = False  # made firm by a client's yes
    names: list[str] = field(default_factory=list)  # pages.list only
    count: int | None = None  # pages.list only


@dataclass
class Clause:
    msg: ParsedMessage
    start: int
    end: int
    sentence: tuple[int, int]

    @property
    def text(self) -> str:
        return self.msg.text[self.start : self.end]

    @property
    def whole(self) -> str:
        return self.msg.text[slice(*self.sentence)]


# ---------- cutting a message into clauses ----------

_EMOJI = "\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200D"
# "Home 🏠, about aur contact": an emoji inside a list does not end the sentence.
_INNER = rf"[{_EMOJI}]+(?=[ \t]*(?:[,&+₹]|\d[\d,]*(?:\d{{3}}|k)\b|aur\b|and\b))"
_SENTENCE = re.compile(
    rf"[^\n.!?।{_EMOJI}]+(?:(?:(?<=\brs)\.|[.!?।](?![\s{_EMOJI}]|$)|{_INNER})[^\n.!?।{_EMOJI}]*)*[.!?।]*", re.I
)
_PAGES_HEAD = re.compile(r"^(?:\w+ ){0,2}(?:pages(?: \w+)?|page(?: list| names?)?\s*(?=:))\s*:?$", re.I)
_CUT = re.compile(
    r"(?<!\d),|,(?!\d)|;|\s[-–—]\s"
    r"|(?<=\s)(?:but|lekin|magar)(?=\s)"
    r"|(?<=\s)(?:and|also)(?=\s+(?:i|we|you|please|the|it|my|our|can|no|don)\b)"
    r"|(?<=chahiye )aur(?=\s)|(?<=dunga )aur(?=\s)|(?<=dungi )aur(?=\s)|(?<=denge )aur(?=\s)"
    r"|(?<=hai )aur(?=\s)|(?<=karna )aur(?=\s)|(?<=lena )aur(?=\s)|(?<=karo )aur(?=\s)|(?<=do )aur(?=\s)",
    re.I,
)
_LEAD = re.compile(
    r"^(?:[\W_]+(?<![₹(])|(?:hi+|hello|hey|namaste|namaskar|sir|bhai|ok(?:ay)?|so|aur|and|also|but|lekin)(?=[\s,])|nahi+n?(?=\W+\d))+", re.I
)


def _tidy(text: str, start: int, end: int) -> tuple[int, int]:
    """Drop greetings, joining words, emoji and spaces from both ends of a quote."""
    lead = _LEAD.match(text[start:end])
    if lead:
        start += lead.end()
    while end > start and not (text[end - 1].isalnum() or text[end - 1] in "?)%"):
        end -= 1
    return start, end


MAX_SENTENCE = 800


def sentences(msg: ParsedMessage) -> list[tuple[int, int]]:
    out = []
    for m in _SENTENCE.finditer(msg.text):
        start = m.start()
        while start < m.end():
            end = m.end()
            if end - start > MAX_SENTENCE:  # keeps a wall of text without full stops quick
                space = msg.text.rfind(" ", start, start + MAX_SENTENCE)
                end = space if space > start else start + MAX_SENTENCE
            a, b = _tidy(msg.text, start, end)
            if a < b:
                out.append((a, b))
            start = end
    return _join_page_list(msg.text, out)


def _join_page_list(text: str, found: list[tuple[int, int]]) -> list[tuple[int, int]]:
    """"Pages:" with one page on each line below it is one sentence."""
    out: list[tuple[int, int]] = []
    in_list = False
    for a, b in found:
        gap = text[out[-1][1] : a] if out else ""
        short = len(text[a:b].split()) <= 3 and not re.search(r"\d{2,}|[?:]", text[a:b])
        if in_list and short and gap.count("\n") == 1:
            out[-1] = (out[-1][0], b)
            continue
        in_list = bool(_PAGES_HEAD.match(text[a:b] + text[b : b + 2].strip()))
        out.append((a, b))
    return out


def clauses(msg: ParsedMessage) -> list[Clause]:
    out: list[Clause] = []
    for s_start, s_end in sentences(msg):
        marks = [(m.start(), m.end()) for m in _CUT.finditer(msg.text, s_start, s_end)]
        starts, ends = [s_start] + [e for _, e in marks], [s for s, _ in marks] + [s_end]
        parts: list[Clause] = []
        for a, b in zip(starts, ends):
            a, b = _tidy(msg.text, a, b)
            if a >= b:
                continue
            piece = Clause(msg, a, b, (s_start, s_end))
            # "Online ordering, baad mein dekhte hain": the doubt belongs to what came before.
            if parts and SOFT.search(piece.text) and not mentions_topic(piece.text):
                parts[-1].end = b
            else:
                parts.append(piece)
        out += parts
    return out


def is_question(c: Clause) -> bool:
    if REQUEST_QUESTION.match(c.whole):
        return False
    return c.whole.endswith("?") or bool(QUESTION_WORD.search(c.text))


# ---------- topics ----------

IMAGES = rx(r"photos?|pics?|pictures?|images?|photographs?|tasveer\w*|videos?")
TEXT = rx(r"texts?|contents?|menu items?|menu list|menu|prices?|price list|rate list|write-?ups?|copywriting|(?<!the )descriptions?|matter|(?<!view the )(?<!see the )(?<!view )(?<!see )(?<!more )details(?! (?:about|of|on|regarding))")
ALL_CONTENT = rx(r"(?:all|sab|saara|sara|pura|poora|full)(?: the)?(?: kuch)? (?:content|details|cheeze\w*)|text (?:and|aur|&) (?:photos|images)")
DOMAIN = rx(r"domains?(?: name)?")
HOSTING = rx(r"hosting|server(?![ -]?(?:side|related))")
BUDGET = rx(r"budget|price|cost|charges?|fees?|payment|paise|paisa|rate|total|amount|quote")
APPROVAL = rx(r"approv\w*|final (?:decision|say|call|ok|yes)|sign[ -]?off|finali[sz]e|final (?:kar(?:enge|ega|egi|unga|ungi|na))")
REVISION = rx(r"revisions?|rounds?|iterations?|corrections?|changes?|baar changes?")
SHARED = rx(r"dono|both|ye|yeh|wo|woh|inhe|unhe|them|it|sab|everything")
INCLUDED = rx(r"includ(?:ed|es|e|ing)|shamil|ke saath|inclusive|covers?|mein hi|isi mein")
SEPARATE = rx(r"alag(?: se)?|separate(?:ly)?|extra|not included|exclud\w+|include nahi+n?|included nahi+n?")
_ALL_TOPICS = [IMAGES, TEXT, DOMAIN, HOSTING, BUDGET, APPROVAL, REVISION, PAGE_NAMES, rx(r"pages?|deadline")]


def mentions_topic(text: str) -> bool:
    return any(p.search(text) for p in _ALL_TOPICS) or any(p.search(text) for *_, p in FEATURES)


# ---------- who does it ----------

_I_DO = rx(
    r"(?:de |bhej |kar |likh |le |la |laa |provide kar |arrange kar |send kar |share kar )?(?:dunga|dungi|doonga|doongi|denge|lunga|lungi|lenge)"
    r"|bhej(?:unga|ungi|enge)|kar(?:unga|ungi|enge)|likh(?:unga|ungi|enge)"
    r"|(?:likh|bhej|kar|de|le|bana) (?:du|dun|doon)"
    r"|(?<!so )(?:i|we)(?:(?:'|’)?ll| will| can| shall| am going to)(?: \w+)? (?:send|provide|give|supply|share|arrange|handle|buy|take care|write|upload|get|do|manage)"
    r"|(?:will be|are|is) (?:provided|supplied|shared|given)(?! by (?:you|the (?:developer|designer|freelancer)))|(?:provided|supplied) by (?:me|us)"
    r"|(?:from|by) (?:my|our) side|(?:meri|hamari|humari|apni) (?:taraf|side) se"
)
_YOU_DO = rx(
    rf"(?!you can see)(?:{YOU_WORDS})\b(?: \w+){{0,3}}? (?:lena|le lena|lo|le lo|le le|karna|kar lena|kar do|kar dena|karo|karoge|kar doge|doge|de do|dena|daal dena|dalna|likhna|likh do|likh dena|banana|bana do|dekh lena|khareed\w*|arrange|handle|manage|buy|provide|supply|write|use|find|take care|get|do|send|give"
    r"|(?:de |bhej |kar |likh |le )?(?:denge|lenge|karenge|bhejenge|likhenge|sambhal\w*(?: lena)?|kharid\w*(?: lena)?))"
    r"|(?:you|freelancer) (?:will|should|can|have to|need to|must|please)(?: \w+)?"
    r"|(?:please )?(?:arrange|handle|take care of|buy|manage|provide) (?:the |both |domain|hosting|it)"
    r"|(?:from|by) your side|aap(?:ki|ke) (?:taraf|side) se"
)
_HAVE = rx(
    r"already|pehle se|(?:mere|hamare|humare|apne) paas|(?:is|are) (?:ready )?with (?:me|us)|(?:i|we) (?:have|own|bought)|(?:i|we)(?:'|’)ve|le (?:liya|rakha|chuk[aei])"
)


def _doer(text: str, client: bool) -> str | None:
    """'client' or 'freelancer', seen from the side of whoever wrote the text."""
    if _YOU_DO.search(text):
        return "freelancer" if client else "client"
    if _I_DO.search(text):
        return "client" if client else "freelancer"
    return None


# ---------- how firm the wording is ----------


_STORY = rx(
    r"friends?|dost|cousin|neighbou?r|competitors?|previous(?:ly)?|last (?:time|year|developer|designer|guy)"
    r"|(?:old|existing|current|purani|purana) (?:web ?)?site\b.{0,30}\b(?:cost|had|has|was|tha|thi)|pehle wal[aei]|paid|charged|someone|unhone|unk[aei]|uska|uski|uske"
)


def firmness(c: Clause, client: bool) -> tuple[str | None, str | None]:
    if story := _STORY.search(c.whole):
        return "details_missing", f"“{story[0]}” suggests this may be about somebody else's project."
    soft = SOFT.search(c.text)
    if soft:
        meaning = next((m for p, m in RISKY if p.search(soft[0])), None)
        return "soft_reply", f"“{soft[0]}” is not a yes." if not meaning else f"“{soft[0]}”: {meaning[0].lower()}{meaning[1:]}"
    if client and is_question(c):
        return "only_asked", "The client asked about this but did not decide it."
    return None, None


def claim(c: Clause, client: bool, item: str, value, *, problem=None, why=None, span=None, **extra) -> Claim:
    if problem is None:
        problem, why = firmness(c, client)
    if problem is None and value is None:
        problem, why = "details_missing", why or "This was mentioned, but the words do not settle it."
    if problem is None and item.split(".")[0] not in ("feature", "budget") and NEGATIVE.search(c.text):
        problem, why = "details_missing", "The words say no to something, so what was agreed is not clear."
    start, end = span or (c.start, c.end)
    return Claim(item, value, [(c.msg.id, start, end)], problem, why, **extra)


# ---------- one finder per topic ----------


def _number(word: str) -> int:
    return NUMBER_WORDS.get(word.lower()) or int(word)


_PAGE_COUNT = re.compile(rf"(?<![\w-])({NUM})(?:\s*(?:-|–|to|se|ya|or)\s*({NUM}))?[ -]*pages?(?!\w)", re.I)
_VAGUE_PAGES = rx(r"(?:kuch|few|some|a few|several|many|zyada|multiple|basic|normal|usual|standard|sab|all) (?:\w+ )?pages?")
_JOIN = re.compile(r"\s*(?:,|&|\+|/|\n|\baur\b|\band\b|\bplus\b)\s*", re.I)
_PAGE_FILLER = re.compile(
    rf"\b(?:pages?|chah?iye|chaiye|i|we|need|want|please|a|an|the|with|mujhe|hume|hamein|website|site|ka|ke|ki|ko"
    rf"|bhi|sirf|only|just|make|build|create|me|my|our|for|ek|also|add|kar|do|dena|hona|hone|like|jaise|etc|mein"
    rf"|having|has|have|should|include|includes|including|total|in|it|bas|{NUM})\b",
    re.I,
)
_LIST_START = re.compile(r"^.*(?::|\bwith\b|\bpages? (?:like|such as|jaise)\b|\bhaving\b|\bincluding\b)", re.I | re.S)


def _page_names(text: str) -> list[str]:
    """'Home, menu aur contact page chahiye' -> Home, Menu, Contact"""
    if not rx("pages?").search(text) and not (
        ANCHOR_PAGES.search(text) and len(PAGE_NAMES.findall(text)) >= 2
    ):
        return []
    head = _LIST_START.match(text)
    if head and PAGE_NAMES.search(text[head.end() :]):
        text = text[head.end() :]
    names, unknown = [], []
    headed = bool(head and rx(r"pages(?: \w+)?").search(head[0]))
    for part in _JOIN.split(text):
        if any(p.search(part) for *_, p in FEATURES) and not PAGE_NAMES.search(part):
            continue
        clean = " ".join(re.sub(r"[^\w ]", " ", _PAGE_FILLER.sub(" ", part)).split())
        known = PAGE_NAMES.search(part)
        plain = known and set(clean.lower().split()) <= set(known[0].lower().split()) | {"photo", "image", "online", "customer"}
        # "our team in developing a single page website" does not ask for a Team page.
        near = known and not re.search(r"\bpages? about \w", part, re.I) and (
            re.search(rf"\b{re.escape(known[0])}(?: \w+)? pages?\b", part, re.I)
            or re.search(rf"\bpages?\b\W*(?:\w+ ){{0,2}}{re.escape(known[0])}\b", part, re.I)
        )
        if known and (plain or near):
            name = "Home" if known[0].lower() in ("homepage", "home page") else known[0]
        elif known and headed and len(clean.split()) <= 3:
            name = clean  # "pages like home, book your service, contact"
        elif known:
            continue  # "must feel like my shop" is not a Shop page
        elif clean and len(clean.split()) <= 2 and not re.search(r"\d", clean) and names:
            unknown.append((len(names), clean))
            continue
        elif re.search(r"\blanding page", part, re.I):
            name = "Landing"
        else:
            continue
        name = name[0].upper() + name[1:]
        if name.lower() not in [n.lower() for n in names]:
            names.append(name)
    # A word we do not know counts as a page only between two that we do.
    for at, name in reversed(unknown):
        if at < len(names):
            names.insert(at, name[0].upper() + name[1:])
    return names


_ABOUT_TEXT = rx(r"(?:contents?|texts?|copy|write-?ups?) (?:for|of) (?:the )?\w+")


def _maybe_pages(c: Clause, names: list[str]) -> list[Claim]:
    """"A site with bio, topics, testimonials and contact": the words that are not known pages must not vanish."""
    head = _LIST_START.match(c.whole)
    if not head or len(names) < 2:
        return []
    out, at, done = [], head.end(), {n.lower() for n in names}
    for m in [*_JOIN.finditer(c.whole, head.end()), None]:
        a, b = _tidy(c.msg.text, c.sentence[0] + at, c.sentence[0] + (m.start() if m else len(c.whole)))
        at = m.end() if m else at
        part = c.msg.text[a:b]
        clean = " ".join(re.sub(r"[^\w ]", " ", _PAGE_FILLER.sub(" ", part)).split()).lower()
        if not clean or len(part.split()) > 3 or clean in done or mentions_topic(part) or SOFT.search(part) or VERB.search(part) or re.search(r"\d", part):
            continue
        why = "This is in a list with the pages, but it may not be a page. Check what it means."
        out.append(claim(c, True, f"other.{'_'.join(clean.split())}", None, problem="details_missing", why=why, span=(a, b)))
    return out


def find_pages(cs: list[Clause], client: bool, asked: set[str]) -> list[Claim]:
    c = cs[0]
    text, (start, end) = c.whole, c.sentence
    if _ABOUT_TEXT.search(text) and not rx("pages").search(text):
        return []  # "written content for about, blog, faq" is about who writes, not which pages
    scope = Clause(c.msg, start, end, c.sentence)
    vague = _VAGUE_PAGES.search(text)
    count = _PAGE_COUNT.search(text)
    names = _page_names(text)
    if not names and "pages.list" in asked and PAGE_NAMES.search(text) and not NEGATIVE.search(text):
        names = _page_names(text + " page")
    if not count and "pages.list" in asked:
        count = re.fullmatch(rf"\W*({NUM})()\W*", text, re.I)
    if not names and not count and vague:
        why = f"“{vague[0]}” does not say which pages."
        return [claim(scope, client, "pages.list", None, problem="vague_wording", why=why)]
    if not names and not count:
        if rx("pages?").search(text) and client and not is_question(scope):
            return [claim(scope, client, "pages.list", None)]
        return []
    if names and re.search(r"\bfor (?:our|my) (?:existing |current )?landing page", text, re.I):
        return [claim(scope, client, "pages.list", None, why="This is about a page that already exists.", problem="details_missing")]
    if names and NEGATIVE.search(text) and not SOFT.search(text):
        return [claim(scope, client, "pages.list", None)]
    # Keep the quote to the part of the sentence that is about pages.
    if len(cs) > 1:
        about = [
            x for x in cs
            if rx("pages?").search(x.text) or any(rx(re.escape(n)).search(x.text) for n in names)
        ]  # fmt: skip
        if about:
            scope = Clause(c.msg, about[0].start, about[-1].end, c.sentence)
    if count and count[2]:
        why = f"“{count[0]}” is a range, not one number."
        return [claim(scope, client, "pages.list", None, problem="range_given", why=why)]
    n = _number(count[1]) if count else None
    if n == 0:
        return []
    if n == 1 and len(names) > 1:
        n = None  # "ek contact page bhi"
    value = ", ".join(names) or f"{n} page{'s' if n != 1 else ''}"
    return [claim(scope, client, "pages.list", value, names=names, count=n)]


_EXISTS = rx(r"already (?:has|have|had|built|exists?)")
_SKILL = rx(r"experienced?|exp|knowledge|background|skills?|skilled|expert(?:ise)?|familiar\w*|proficien\w+|portfolio of")


def find_features(cs: list[Clause], client: bool, listed: bool, pages: list[Claim]) -> list[Claim]:
    out = []
    page_words = {n.lower() for p in pages for n in p.names}
    wants = listed or bool(DEMAND.search(cs[0].whole))
    denies = any(NEGATIVE.search(c.text) for c in cs)
    for c in cs:
        for slug, label, pattern in FEATURES:
            hit = pattern.search(c.text)
            if not hit or hit[0].lower() in page_words or label.lower() in page_words:
                continue
            if slug == "gallery" and any("gallery" in w for w in page_words):
                continue
            if slug in ("logo", "gallery") and (_I_DO.search(c.text) or _HAVE.search(c.text)):
                continue  # "logo main bhej dunga" is about content, not a logo to design
            item = f"feature.{slug}"
            if client and _EXISTS.search(c.text):
                why = "This says it already exists, so it is not clear what has to be built."
                out.append(claim(c, client, item, None, problem="details_missing", why=why))
                continue
            if client and _SKILL.search(c.text):
                why = "This is about the freelancer's experience, so it is not clear if the website needs it."
                out.append(claim(c, client, item, None, problem="details_missing", why=why))
                continue
            if NEGATIVE.search(c.text) and not SOFT.search(c.text):
                out.append(claim(c, client, item, EXCLUDED))
            elif denies and not VERB.search(c.text) and not SOFT.search(c.text):
                why = "The same sentence says no to something, so it is not clear if this is wanted."
                out.append(claim(c, client, item, None, problem="details_missing", why=why))
            elif client and not wants and not SOFT.search(c.text) and not is_question(c):
                why = "The client mentioned this but did not clearly ask for it."
                out.append(claim(c, client, item, None, problem="details_missing", why=why))
            else:
                out.append(claim(c, client, item, "Included"))
    return out


def find_content(cs: list[Clause], client: bool, asked: set[str]) -> list[Claim]:
    out = []
    for i, c in enumerate(cs):
        images, text = IMAGES.search(c.text), TEXT.search(c.text)
        if images and rx(r"gallery").search(c.text) and not _doer(c.text, client):
            images = None
        if ALL_CONTENT.search(c.text):
            images = text = True
        who = _doer(c.text, client)
        if text and not who and _ABOUT_TEXT.search(c.whole) and (who := _doer(c.whole, client)):
            c = replace(c, start=c.sentence[0], end=c.sentence[1])  # "content for about, blog, faq will be provided by me"
        # "photos aur menu, dono main dunga"
        if (images or text) and not who and i + 1 < len(cs) and SHARED.search(cs[i + 1].text) and not mentions_topic(cs[i + 1].text):
            who = _doer(cs[i + 1].text, client)
            c = replace(c, end=cs[i + 1].end)
        if not images and not text and who and 0 < len(asked) <= 2 and not mentions_topic(c.text):
            images, text = "content.images" in asked, "content.text" in asked
        if not images and not text:
            continue
        stock = rx(r"stock (?:photos?|images?|pics?)|(?:google|internet|net) se").search(c.text)
        if images and rx(r"(?:from|of) (?:my|our)|mer[aei] (?:insta\w*|page|phone) se").search(c.text):
            value = "Client supplies them"  # "use photos from my Instagram"
        elif images and stock:
            value = "Stock photos"
        elif who:
            value = "Client supplies them" if who == "client" else "Freelancer supplies them"
        elif images and client and _HAVE.search(c.text) and not text and not rx("a (?:picture|photo|image|video)|few|some|kuch|thod[aei]").search(c.text):
            value = "Client supplies them"  # "we already have all the photos"
        elif _HAVE.search(c.text) or rx(r"supply|provide|send|share|bhej\w*|likh\w*").search(c.text):
            value = None
        else:
            continue  # "menu" or "price" on its own is not about who supplies content
        for present, item in ((images, "content.images"), (text, "content.text")):
            if present:
                out.append(claim(c, client, item, value))
    return out


def _span(c: Clause, m: re.Match) -> tuple[int, int]:
    return c.start + m.start(), c.start + m.end()


_DAY = r"(\d{1,2})(?:st|nd|rd|th)?"
_FULL_DATE = re.compile(
    rf"\b{_DAY}\s*(?:of\s+)?({MONTH})\b(?:,?\s*(\d{{4}}))?|\b({MONTH})\s+{_DAY}\b(?:,?\s*(\d{{4}}))?"
    r"|\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b(?!\s*(?:k\b|pages?|rounds?|days?|din|weeks?))",
    re.I,
)
_DATE_RANGE = re.compile(rf"\b\d{{1,2}}(?:st|nd|rd|th)?\s*(?:-|–|to|se)\s*\d{{1,2}}(?:st|nd|rd|th)?\s*(?:{MONTH})\b", re.I)
_DURATION = re.compile(
    rf"\b({NUM})(\s*(?:-|–|to|se|ya|or)\s*(?:{NUM}))?\s*(days?|din|weeks?|hafte|hafta|months?|mahine|mahina)\b", re.I
)
_UNITS = {"din": "days", "day": "days", "week": "weeks", "hafte": "weeks", "hafta": "weeks", "month": "months", "mahine": "months", "mahina": "months"}  # fmt: skip
_DUE = rx(
    r"tak|by|before|se pehle|pehle|deadline|live|launch\w*|chah?iye|chaiye|need|want|ready|deliver\w*|complete\w*"
    r"|finish\w*|khatam|done|ho ?jaye?\w*|within|mein|me|in|andar|kar do|bana do|due|date|on|final"
)
_NOT_DUE = rx(r"(?:the|in) (?:last|past) (?:\w+ )?(?:days?|weeks?|months?|years?)|commitment|contract|long[- ]term|meeting|meet|call|milte|milenge|since|birthday|start\w*|shuru|open(?:ed|s|ing)|opened|baje|founded|home delivery|delivery charges?")
_KAL = rx(r"kal|parso+n?")
_HURRY = rx(r"jaldi(?: se jaldi)?|jald se jald|asap|quick(?:ly)?|soon|urgent(?:ly)?|fast")
_LOOSE_DATE = rx(
    r"(?:next|this|coming|agle|is|iss) (?:week|month|hafte|mahine|weekend)|month end|mahine ke end|end of (?:the |this |next )?(?:month|week)"
    r"|weekend|(?:mon|tues|wednes|thurs|fri|satur|sun)day|somvaar|mangalvaar|budhvaar|guruvaar|shukravaar|shanivaar|ravivaar"
    r"|\d{1,2}(?:st|nd|rd|th)|\d{1,2} (?:tareekh|tarikh|taarikh)|tomorrow|today|aaj|diwali|deepavali|holi|eid|christmas|new year|pongal|onam|navratri|durga puja|dussehra|rakhi|ugadi|baisakhi"
    r"|(?:start|mid|end) of \w+|\w+ (?:ke )?(?:start|end) (?:tak|mein)"
)


def _date_value(m: re.Match) -> str | None:
    if m[1] or m[4]:
        day, month, year = (m[1], m[2], m[3]) if m[1] else (m[5], m[4], m[6])
        name = next(x for x in MONTHS if x.lower().startswith(month.lower()[:3]))
        try:
            date(int(year or 2028), MONTHS.index(name) + 1, int(day))
        except ValueError:
            return None
        return f"{int(day)} {name}" + (f" {year}" if year else "")
    day, month = int(m[7]), int(m[8])
    if day <= 12 < month:
        day, month = month, day
    try:
        year = int(m[9]) if m[9] else None
        year = year + 2000 if year and year < 100 else year
        date(year or 2028, month, day)
    except ValueError:
        return None
    return f"{day} {MONTHS[month - 1]}" + (f" {year}" if year else "")


def find_deadline(cs: list[Clause], client: bool, asked: set[str]) -> list[Claim]:
    out = []
    item = "deadline.date"
    for c in cs:
        t = c.text
        due = _DUE.search(t) or item in asked or rx("deadline").search(c.whole)
        if _NOT_DUE.search(t):
            continue
        # "Photos I will share on Monday" is a date for the photos, not for the website.
        if (IMAGES.search(c.whole) or TEXT.search(c.whole)) and _I_DO.search(t) and not rx(r"live|deadline|launch\w*|website|site").search(t):
            continue
        full = _FULL_DATE.search(t)
        if full and full[7] and not full[9] and not (rx(r"tak|by|before|deadline|live|launch\w*|date").search(t) or item in asked):
            full = None  # "1/2" without a year needs a clear deadline word
        span_range, days = _DATE_RANGE.search(t), _DURATION.search(t)
        kal, hurry, loose = _KAL.search(t), _HURRY.search(t), _LOOSE_DATE.search(t)
        if span_range and due:
            why = f"“{span_range[0]}” is a range, not one date."
            out.append(claim(c, client, item, None, problem="range_given", why=why))
        elif full and due and len({_date_value(d) for d in _FULL_DATE.finditer(t)} - {None}) > 1:
            out.append(claim(c, client, item, None, problem="range_given", why="Two dates were given, not one."))
        elif full and due:
            value = _date_value(full)
            why = None if value else f"“{full[0]}” is not a real date."
            out.append(claim(c, client, item, value, problem=None if value else "details_missing", why=why))
        elif days and due and not rx(r"revisions?|support|warranty|free|baad|ago|pehle se").search(t):
            if days[2]:
                why = f"“{days[0]}” is a range, not one date."
                out.append(claim(c, client, item, None, problem="range_given", why=why))
            else:
                n = _number(days[1])
                unit = _UNITS.get(days[3].lower().rstrip("s") if days[3].lower() != "days" else "day", days[3].lower())
                out.append(claim(c, client, item, f"Within {n} {unit[:-1] if n == 1 else unit}"))
        elif kal and (due or rx(r"kar|bana|de|bhej|ho").search(t)):
            why = f"“{kal[0]}” can mean the past or the future, so it is not a date."
            out.append(claim(c, client, item, None, problem="ambiguous_date", why=why))
        elif loose and due:
            why = f"“{loose[0]}” depends on the day it was said. Ask for the exact date."
            out.append(claim(c, client, item, None, problem="ambiguous_date", why=why))
        elif hurry and not rx(r"(?:loading|speed|load|website should be|fast website)").search(t):
            why = f"“{hurry[0]}” is not a date."
            out.append(claim(c, client, item, None, problem="vague_wording", why=why, span=_span(c, hurry)))
    return out


def _near(text: str, pattern: re.Pattern, topic: re.Match) -> bool:
    """"We have had a drop in replies from our domain" does not say that they have a domain to use."""
    return any(max(m.start() - topic.end(), topic.start() - m.end()) <= 40 for m in pattern.finditer(text))


def _pair(domain, hosting) -> str:
    return "Domain and hosting" if domain and hosting else "Domain" if domain else "Hosting"


def find_domain_hosting(cs: list[Clause], client: bool, asked: set[str]) -> list[Claim]:
    out = []
    for i, c in enumerate(cs):
        domain, hosting = DOMAIN.search(c.text), HOSTING.search(c.text)
        if not domain and not hosting:
            if not (_doer(c.text, client) and {"domain.name", "hosting.provider"} & asked) or mentions_topic(c.text):
                continue
            if client and len(asked) > 4:
                continue  # an unnumbered reply to many questions: we cannot tell which one
            domain, hosting = "domain.name" in asked, "hosting.provider" in asked
        who, scope = _doer(c.text, client), c
        for later in cs[i + 1 :]:
            if who or DOMAIN.search(later.text) or HOSTING.search(later.text):
                break
            if (who := _doer(later.text, client)) and not mentions_topic(SHARED.sub("", later.text)):
                scope = replace(c, end=later.end)
            else:
                who = None
        included = INCLUDED.search(c.text) and not SEPARATE.search(c.text) and not NEGATIVE.search(c.text)
        problem = why = None
        if who:
            value = "Client arranges it" if who == "client" else "Freelancer arranges it"
        elif _HAVE.search(c.text) and client and _near(c.text, _HAVE, domain or hosting):
            value = "Client already has it"
        elif included:
            value = "Included in the price"
        elif SEPARATE.search(c.text):
            value = "Paid for separately"
        else:
            value = None
        if NEGATIVE.search(c.text) and not SEPARATE.search(c.text):
            value, problem, why = None, "details_missing", "The words do not say who will arrange it."
        for present, item in ((domain, "domain.name"), (hosting, "hosting.provider")):
            if present:
                made = claim(scope, client, item, value, problem=problem, why=why)
                if value == "Paid for separately" and made.problem == "details_missing":
                    made.problem = made.why = None  # "not included" is a clear answer here
                out.append(made)
    return out


AMOUNT = re.compile(
    r"(?P<cur>₹|\brs\.?|\binr|\brupees)?\s*(?<![\d.])(?P<a>\d[\d,]{0,12}(?:\.\d{1,4})?)(?![\d])\s*(?P<ka>k\b|thousand\b|haza+r\b|lakhs?\b|lacs?\b)?"
    r"(?:\s*(?P<to>-|–|\bto\b|\bse\b|\bya\b|\bor\b|(?:\band\b|\baur\b)(?=\s*(?:₹|rs\.?)?\s*(?:\d[\d,]*\d{3}(?!\d)|\d[\d.]*\s*(?:k|thousand|haza+r|lakhs?|lacs?)\b)))\s*(?:₹|rs\.?)?\s*(?P<b>\d[\d,]{0,12}(?:\.\d{1,4})?)(?!\d)\s*(?P<kb>k\b|thousand\b|haza+r\b|lakhs?\b|lacs?\b)?)?"
    r"\s*(?P<cur2>/-|\brs\b|\brupees\b|\brupaye?\b|\binr\b)?",
    re.I,
)
_NOT_BUDGET = rx(
    r"sell|selling|sells|bechte|bechta|bechti|followers?|customers?|users?|visitors?|products?|orders?|students?|items|advance|above|delivery|per (?:month|plate|kg|piece|person)|monthly|discount|token"
)
_OTHER_MONEY = re.compile(
    r"(?:[$€£]|\b(?:usd|eur|gbp|aed|cad|aud|sgd)\b)\s*\d[\d,.]*(?:\s*(?:-|–|to)\s*[$€£]?\d[\d,.]*)?\s*k?\b"
    r"|\d[\d,.]*\s*k?\s*(?:[$€£]|(?:usd|dollars?|eur|euros?|gbp|aed|dirhams?|cad|aud|sgd)\b)",
    re.I,
)
_ABOUT = rx(r"like(?= ?(?:₹|rs\.? ?)?\d)|around|approx\w*|lagbhag|karib|about|roughly|near(?:ly)?|~|ish|ke aas ?paas|aas ?paas")
_MAX = rx(r"max(?:imum)?|tak|under|up ?to|within|se (?:zyada|jyada|upar) (?:nahi+n?|mat)|not more than|no more than|less than|se kam|ke andar|limit")
_CHEAP = rx(r"low budget|tight budget|small budget|budget (?:is )?(?:\w+ )?(?:kam|low|tight|limited|flexible|small)|cheap|sast[aei]|affordable|reasonable|best price|negotiable|kam (?:price|budget|paise)")
_SCALE = {"k": 1000, "t": 1000, "h": 1000, "l": 100_000}


# "Sorry, I can only do 18,000 now"
_CAN_PAY = r"(?:can|could|will)(?: only)? (?:do|pay|spend|afford|give)|afford|spend|de (?:sakt[aei]|payenge|paunga|paungi)"


def rupees(number: str, unit: str | None) -> int:
    return round(float(number.replace(",", "")) * (_SCALE[unit[0].lower()] if unit else 1))


def indian(n: int) -> str:
    s = str(n)
    head, tail = s[:-3], s[-3:]
    head = re.sub(r"(?<=\d)(?=(\d\d)+$)", ",", head)
    return "₹" + (f"{head},{tail}" if head else tail)


def find_budget(cs: list[Clause], client: bool, asked: set[str]) -> list[Claim]:
    out = []
    for i, c in enumerate(cs):
        t = c.text
        named = BUDGET.search(t) or "budget.amount" in asked
        if (other := _OTHER_MONEY.search(t)) and not _NOT_BUDGET.search(t):
            why = f"“{other[0].strip()}” is not in rupees. BriefReady only reads budgets in rupees."
            out.append(claim(c, client, "budget.amount", None, problem="details_missing", why=why))
            continue
        for m in AMOUNT.finditer(t):
            if _NOT_BUDGET.search(t) or re.match(rf"\s*(?:{MONTH}|pages?|rounds?|days?|din|weeks?|baar)\b", t[m.end() :], re.I):
                continue
            unit = m["ka"] or m["kb"]
            low = rupees(m["a"], unit)
            money = m["cur"] or m["cur2"] or unit or (low >= 1000 and rx(rf"final|fixed|lagega|lagenge|hoga|{_CAN_PAY}").search(t))
            if not (money and (low >= 1000 or named)) and not (named and low >= 500):
                continue
            if re.fullmatch(r"20[2-4]\d", m["a"]) and not money:
                continue  # a year
            if len(m["a"].replace(",", "")) >= 9:
                continue  # a phone number
            if m["b"]:
                why = f"“{m[0].strip()}” is a range, not one agreed amount."
                out.append(claim(c, client, "budget.amount", None, problem="range_given", why=why))
            elif about := _ABOUT.search(t):
                why = f"“{about[0]}” means the amount is not exact."
                out.append(claim(c, client, "budget.amount", None, problem="vague_wording", why=why))
            else:
                extra = " maximum" if _MAX.search(t) else " fixed" if rx("fixed|final").search(t) else ""
                made = claim(c, client, "budget.amount", indian(low) + extra)
                if NEGATIVE.search(t) and not _MAX.search(t) and made.problem is None:
                    made.value, made.problem = None, "details_missing"
                    made.why = "The words say no to something, so the amount is not clear."
                out.append(made)
            break
        else:
            if cheap := _CHEAP.search(t):
                why = f"“{cheap[0]}” is not an amount."
                out.append(claim(c, client, "budget.amount", None, problem="vague_wording", why=why))

        things = [w for p, w in ((DOMAIN, "domain"), (HOSTING, "hosting"), (rx("content"), "content"),
                                 (rx("photos?|images?"), "photos"), (rx("maintenance|support"), "maintenance"),
                                 (rx("gst|tax"), "GST"), (rx("logo"), "logo"), (rx("design"), "design")) if p.search(t)]  # fmt: skip
        apart, inside = SEPARATE.search(t), INCLUDED.search(t)
        # "include a gallery" asks for a feature; "hosting included" is about the price.
        priced = things and (apart or inside) and (named or {"domain", "hosting", "GST", "maintenance"} & set(things))
        if priced:
            listed = " and ".join(filter(None, [", ".join(things[:-1]), things[-1]]))
            listed = listed[0].upper() + listed[1:]
            no = apart or NEGATIVE.search(t)
            out.append(claim(c, client, "budget.includes", f"{listed} not included" if no else listed))
        elif inside and rx("sab(?: kuch)?|everything|all").search(t) and (named or not mentions_topic(t)):
            why = "“Everything” does not say what the price covers."
            out.append(claim(c, client, "budget.includes", None, problem="vague_wording", why=why))
    return out


_KIN = r"partner|brother|father|papa|dad|wife|husband|manager|owner|boss|sister|mother|mummy|mom|director|principal|family|team|bhai|behen|bhaiya"
_THIRD = re.compile(rf"\b(?:mer[aei]|my|our|hamar[aei]|humar[aei]|the)\s+({_KIN})\b|\b({_KIN})\s+(?:bhi\s+)?(?:se|ka|ki|ko|will|has|karega|karegi|karenge|dega|degi|denge|approve|ji)\b", re.I)  # fmt: skip


def find_approval(cs: list[Clause], client: bool, asked: set[str]) -> list[Claim]:
    out = []
    item = "approval.person"
    for c in cs:
        t, third = c.text, _THIRD.search(c.text)
        if not APPROVAL.search(t) and not (item in asked and (third or rx(rf"{I_WORDS}|only me|me").search(t)) and not mentions_topic(t)):
            continue
        if rx("price|rate|budget|design final").search(t) and not third:
            continue
        me = rx(rf"{I_WORDS}|karunga|karungi|dunga|dungi|only me|me").search(_THIRD.sub(" ", t))
        you = rx(YOU_WORDS).search(t)
        if third:
            kin = (third[1] or third[2]).lower()
            value = f"The client and their {kin}" if me and client else f"The client's {kin}"
        elif me:
            value = "The client" if client else "The freelancer"
        elif you:
            value = "The freelancer" if client else "The client"
        else:
            value = None
        out.append(claim(c, client, item, value))
    return out


_ROUNDS = re.compile(
    rf"\b({NUM})(\s*(?:-|–|to|se|ya|or)\s*(?:{NUM}))?\s*(?:free |design |more |baar |times? |bar )*"
    r"(?:rounds?|revisions?|changes?|iterations?|corrections?|baar|times?)\b",
    re.I,
)
_LOOSE_ROUNDS = rx(r"(?:unlimited|kuch|few|a few|some|minor|chhote?|small|multiple|jitne|any|as many) (?:\w+ )?(?:revisions?|rounds?|changes?|corrections?)")


def find_revisions(cs: list[Clause], client: bool, asked: set[str]) -> list[Claim]:
    out = []
    item = "revisions.count"
    for c in cs:
        t = c.text
        m, loose = _ROUNDS.search(t), _LOOSE_ROUNDS.search(t)
        if m and not (REVISION.search(t) or item in asked):
            m = None
        if not m and item in asked and (bare := re.fullmatch(rf"\W*({NUM})\W*", t, re.I)):
            m = re.match(rf"\W*({NUM})()\W*", bare[0], re.I)
        if m and m[2]:
            out.append(claim(c, client, item, None, problem="range_given", why=f"“{m[0]}” is a range, not one number."))
        elif m:
            n = _number(m[1])
            out.append(claim(c, client, item, f"{n} round{'s' if n != 1 else ''}"))
        elif loose:
            out.append(claim(c, client, item, None, problem="vague_wording", why=f"“{loose[0]}” sets no limit."))
    return out


_SITE = r"(?:e-?commerce |business |company |online |modern |simple |new |good |nice |professional |\w+ )?(?:web ?sites?|web ?page|landing page|online store|web app|mobile app|app|portal|site)"
_FOR = re.compile(
    r"\b(?P<site>website|web site|site|landing page|online store|web app|mobile app|app|portal)\s+for\s+(?P<det>my|our|a|an|the)?\s*"
    r"(?P<who>[A-Za-z][\w'’&-]*(?:\s+(?!and\b|with\b|by\b|include|including\b|having\b|quick|asap\b|in\b|within\b|that\b|which\b|where\b|so\b|soon\b|on\b|at\b|before\b|under\b|budget\b|fast\b|urgent|to\b|for\b|as\b|or\b|called\b|named\b|it\b|i\b|we\b)[A-Za-z][\w'’&-]*){0,3})",
    re.I,
)
_KE_LIYE = re.compile(
    r"\b(?:mer[aei]|hamar[aei]|humar[aei]|apn[aei])\s+(?P<who>[\w'’&-]+(?:\s+(?!ke\b|ki\b|ka\b)[\w'’&-]+){0,2})\s+(?:ke\s+liye|k\s+liye|ki|ka)\s+(?:ek\s+)?(?:\w+\s+){0,2}?(?P<site>website|site|app|online store)\b",
    re.I,
)
_ASKS_SITE = re.compile(
    rf"\b(?:build|make|create|re-?design|design|re-?vamp|develop|need|want|looking for|chahiye)\s+(?:me\s+|us\s+)?(?:a\s+|an\s+|the\s+|ek\s+|my\s+|our\s+)?{_SITE}\b"
    rf"|\b(?:website|site|online store|mobile app|app)\s+(?:chah?iye|chaiye|ban\w+)\b",
    re.I,
)


def find_project(cs: list[Clause], client: bool, _: set[str]) -> list[Claim]:
    if not client:
        return []
    c = cs[0]
    whole = Clause(c.msg, *c.sentence, c.sentence)
    if (m := _FOR.search(whole.text)) and not re.fullmatch(r"mobiles?|desktop|phones?|me|errors?|free|sale", m["who"].strip(), re.I):
        who = re.sub(r"\s+(?:please|pls|plz|sir|asap)$", "", m["who"].strip(), flags=re.I)
        det = (m["det"] or "").lower()
        if det in ("my", "our", "a", "an"):
            who = ("an " if who[0].lower() in "aeiou" else "a ") + who
        value = f"{m['site'][0].upper()}{m['site'][1:].lower()} for {who}"
    elif m := _KE_LIYE.search(whole.text):
        value = f"{m['site'][0].upper()}{m['site'][1:].lower()} for {m['who']}"
    elif m := _ASKS_SITE.search(whole.text):
        kind = re.search(r"landing page|online store|e-?commerce|mobile app|web app|\bapp\b|portal", m[0], re.I)
        value = (kind[0][0].upper() + kind[0][1:].lower()) if kind else "Website"
        value = "Online store" if value.lower().startswith("e") else value
    else:
        return []
    return [claim(whole, client, "project.type", value, span=_span(whole, m))]


_COLOUR = r"red|blue|green|yellow|orange|pink|purple|black|white|gold(?:en)?|brown|grey|gray|maroon|navy|cream|teal|laal|lal|neela|peela|hara|safed|kala"
_COLOURS = re.compile(rf"\b(?:{_COLOUR})(?:\s*(?:,|and|aur|&)\s*(?:{_COLOUR}))*\b(?=(?:\s+\w+)?\s+(?:colou?rs?|theme|rang))", re.I)


def find_style(cs: list[Clause], client: bool, _: set[str]) -> list[Claim]:
    if not client:
        return []
    out = []
    for c in cs:
        hits = [(m.start(), m.end()) for p, meaning in RISKY if meaning in STYLE_MEANINGS for m in p.finditer(c.text)]
        for a, b in sorted(hits):
            why = f"“{c.text[a:b]}” means different things to different people."
            out.append(claim(c, client, "style.look", None, problem="vague_wording", why=why, span=(c.start + a, c.start + b)))
        if m := _COLOURS.search(c.text):
            out.append(claim(c, client, "style.colours", m[0][0].upper() + m[0][1:]))
    return out


_LIST_CUT = re.compile(r"\s+(?:and|aur|with|plus)\s+|\s*[,;:&+]\s*", re.I)
_SMALL_WORDS = rx(
    DEMAND.pattern[len(r"(?<!\w)(?:") : -len(r")(?!\w)")]
    + r"|a|an|the|my|our|your|for|to|of|in|on|it|is|are|be|this|that|some|all|also|just|only|very|new|good|morning|afternoon|evening|thanks|thank|haa+n?|yes|ji|ok|can|you|i|we|hey|hi|hello|sir|bhai|have|get|like"
    r"|main|mein|me|hai|hain|h|ek|ke|ki|ka|ko|liye|mujhe|hume|humko|mera|meri|mere|website|site|app|web|page|pages|business|shop"
)


def _left_over(whole: Clause, found: list[Claim]) -> list[Claim]:
    """"A logo and social media posts": one half is a known feature, the other half must not vanish."""
    if not found or not all(f.item.startswith(("feature.", "project.type", "style.")) for f in found):
        return []
    project = [(a, b) for f in found if f.item in ("project.type", "style.look") for _, a, b in f.evidence]
    taken = [(a, b) for f in found if f.item.startswith("other.") for _, a, b in f.evidence]
    marks = list(_LIST_CUT.finditer(whole.text))
    if not marks:
        return []
    starts, ends = [0] + [m.end() for m in marks], [m.start() for m in marks] + [len(whole.text)]
    out = []
    for a, b in zip(starts, ends):
        a, b = _tidy(whole.msg.text, whole.start + a, whole.start + b)
        part = Clause(whole.msg, a, b, whole.sentence)
        words = re.findall(r"[a-z0-9]+", _SMALL_WORDS.sub(" ", part.text).lower())
        if len(words) < 2 or mentions_topic(part.text) or any(p.search(part.text) for p, _ in RISKY) or _COLOURS.search(part.text):
            continue
        if any(x < b and a < y for x, y in project + taken):
            continue
        why = "This was asked for, but it does not fit the usual website topics. Check what it means."
        out.append(claim(part, True, f"other.{'_'.join(words[:5])}", None, problem="details_missing", why=why))
    return out


_LIST_HEAD = rx(r"features?|functions?|functionalit\w+|requirements?|includ(?:e|es|ing)|following|below|needs?|must have|deliver\w*")


def _listed(msg: ParsedMessage, found: list[tuple[int, int]]) -> set[tuple[int, int]]:
    """"I want a website with below features:" and one feature on each line: every line is asked for."""
    out: set[tuple[int, int]] = set()
    in_list = False
    for at, (a, b) in enumerate(found):
        if at:
            gap = msg.text[found[at - 1][1] : a]
            in_list = in_list and gap.count("\n") == 1 and len(msg.text[a:b].split()) <= 5 and not msg.text.startswith(("?", ":"), b)
            if in_list:
                out.add((a, b))
                continue
        head = msg.text[a:b]
        in_list = bool(re.match(r"\s*[:\-–]+[ \t]*\n", msg.text[b:]) and DEMAND.search(head) and _LIST_HEAD.search(head) and not NEGATIVE.search(head) and not SOFT.search(head))
    return out


def find(msg: ParsedMessage, client: bool, asked: set[str]) -> list[Claim]:
    out: list[Claim] = []
    groups: dict[tuple[int, int], list[Clause]] = {}
    for c in clauses(msg):
        groups.setdefault(c.sentence, []).append(c)
    listed = _listed(msg, list(groups)) if client else set()
    for cs in groups.values():
        found = find_project(cs, client, asked) + find_style(cs, client, asked)
        pages = find_pages(cs, client, asked)
        if client and pages and pages[0].names:
            pages += _maybe_pages(cs[0], pages[0].names)
        features = find_features(cs, client, cs[0].sentence in listed, pages)
        if any(f.item == "project.type" and (f.value or "").startswith("Online store") for f in found):
            features = [f for f in features if f.item != "feature.online_store"]
        found += pages + features
        for finder in (find_content, find_deadline, find_domain_hosting, find_budget, find_approval, find_revisions):
            found += finder(cs, client, asked)
        # A request nothing above understood must not vanish.
        whole = Clause(msg, *cs[0].sentence, cs[0].sentence)
        asks = DEMAND.search(whole.text) and len(whole.text.split()) >= 3 and not is_question(whole)
        if not found and client and (asks or whole.sentence in listed):
            slug = "_".join(re.findall(r"[a-z0-9]+", whole.text.lower())[:5]) or "request"
            why = "This does not fit the usual website topics. Read it and decide what it means."
            found.append(claim(whole, client, f"other.{slug}", None, problem="details_missing", why=why))
        # The same goes for one part of a list, such as "event calendar".
        elif client and any(f.item.startswith("feature.") for f in found) and DEMAND.search(whole.text):
            used = [(a, b) for f in found for _, a, b in f.evidence if f.item != "project.type"]
            for c in cs:
                words = re.findall(r"[a-z0-9]+", c.text.lower())
                if len(words) >= 2 and not any(a < c.end and c.start < b for a, b in used):
                    why = "This was listed, but it does not fit the usual website topics. Check what it means."
                    found.append(claim(c, client, f"other.{'_'.join(words[:5])}", None, problem="details_missing", why=why))
        if client and DEMAND.search(whole.text) and not is_question(whole):
            found += _left_over(whole, found)
        out += found
    if client and not out and other_script(msg.text):
        start, end = _tidy(msg.text, 0, len(msg.text))
        why = "BriefReady reads English and Hinglish in English letters. Read this message yourself."
        item = f"other.unread_{msg.id.replace('.', '_')}"
        out.append(Claim(item, None, [(msg.id, start, end)], "details_missing", why))
    return out


_OTHER_SCRIPT = re.compile(r"[\u0900-\u0DFF\u0600-\u06FF]")


def other_script(text: str) -> bool:
    return len(_OTHER_SCRIPT.findall(text)) >= 3


def suggested_date(msg: ParsedMessage, quote: str) -> str | None:
    """12 January + 'kal tak' -> 13 January, for the question only. Never a value."""
    if not msg.date or not (m := _KAL.search(quote)):
        return None
    day = date.fromisoformat(msg.date) + timedelta(days=1 if m[0].lower() == "kal" else 2)
    return f"{day.day} {MONTHS[day.month - 1]}"
