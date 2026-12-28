"""At most five questions, in the order that affects a price most: scope, date, cost, content, approval."""

import re

from .claims import AMOUNT, indian, rupees, suggested_date
from .contract import MAX_QUESTIONS, Item, Message, Question, QuestionText


def _two_amounts(item: Item) -> tuple[str, str] | None:
    """The first and the last amount the client named, as they wrote them."""
    said = [m[0].strip() for e in item.evidence for m in AMOUNT.finditer(e.quote) if m["b"] or m["ka"] or rupees(m["a"], None) >= 500]
    return (said[0], said[-1]) if said and said[0] != said[-1] else None


def build(items: list[Item], messages: list[Message]) -> list[Question]:
    by_id = {i.id: i for i in items}
    chat = {m.id: m for m in messages}
    is_open = {i.id for i in items if i.status != "confirmed"}
    out: list[Question] = []

    def quotes(item_id: str) -> str:
        return " / ".join(e.quote for e in by_id[item_id].evidence)

    def ask(ids: list[str], en: str, hinglish: str):
        out.append(Question(id=f"q.{ids[0]}", item_ids=ids, text=QuestionText(en=en, hinglish=hinglish)))

    features = [i for i in items if i.id.startswith("feature.") and i.id in is_open]
    names = [f.label[0].lower() + f.label[1:] for f in features][:4]
    en_list = " and ".join(filter(None, [", ".join(names[:-1]), names[-1]])) if names else ""
    hi_list = " aur ".join(filter(None, [", ".join(names[:-1]), names[-1]])) if names else ""
    feature_en = f"Do you want {en_list} now, later or not at all?"
    feature_hi = f"{hi_list[:1].upper()}{hi_list[1:]} abhi chahiye, baad mein, ya nahi chahiye?"
    # "Haan chahiye", then "rehne do": name both answers instead of asking from the start.
    if len(features) == 1 and features[0].reason.code == "contradiction":
        own = [e.quote for e in features[0].evidence if chat[e.message_id].role == "client"]
        if len(own) > 1:
            feature_en = f"About {en_list}: you first said “{own[0]}” and later “{own[-1]}”. Do you want it or not?"
            feature_hi = f"{hi_list[:1].upper()}{hi_list[1:]}: pehle “{own[0]}” bola tha, baad mein “{own[-1]}”. Chahiye ya nahi?"
    feature_ids = [f.id for f in features]

    if "pages.list" in is_open:
        page = by_id["pages.list"]
        if page.reason.code == "contradiction":
            en, hi = "How many pages do you need in total, and which ones?", "Total kitne pages chahiye, aur kaun kaun se?"
        else:
            en = "Which pages do you need, for example Home, Menu and Contact?"
            hi = "Kaun kaun se pages chahiye, jaise Home, Menu aur Contact?"
        if features:
            en, hi = f"{en} {feature_en}", f"{hi} {feature_hi}"
        ask(["pages.list", *feature_ids], en, hi)

    if "deadline.date" in is_open:
        due = by_id["deadline.date"]
        day = next((d for e in due.evidence if (d := suggested_date(chat[e.message_id], e.quote))), None)
        if day:
            ask(["deadline.date"], f"Should the full website be live by {day}, or do you want to see a design first?",
                f"Poori website {day} tak live chahiye, ya pehle design dekhna hai?")  # fmt: skip
        else:
            ask(["deadline.date"], "By which date must the website be live?", "Website kis date tak live chahiye?")

    if features and "pages.list" not in is_open:
        ask(feature_ids, feature_en, feature_hi)

    money = [i for i in ("budget.amount", "budget.includes", "domain.name", "hosting.provider") if i in is_open]
    if money:
        en, hi = [], []
        if "budget.amount" in money:
            amount = None
            if by_id["budget.amount"].reason.code in ("range_given", "vague_wording"):
                m = next((m for m in AMOUNT.finditer(quotes("budget.amount")) if m["ka"] or m["kb"] or rupees(m["b"] or m["a"], None) >= 500), None)
                if m:
                    amount = indian(rupees(m["b"] or m["a"], m["kb"] or m["ka"]))
            said = _two_amounts(by_id["budget.amount"]) if by_id["budget.amount"].reason.code == "contradiction" else None
            if said:
                en.append(f"You first said “{said[0]}” and later “{said[1]}”. What is the final budget?")
                hi.append(f"Pehle “{said[0]}” bola tha, baad mein “{said[1]}”. Final budget kitna hai?")
            else:
                en.append(f"Is {amount} the maximum budget?" if amount else "What is your maximum budget?")
                hi.append(f"Budget maximum {amount} hai?" if amount else "Maximum budget kitna hai?")
        both = [n for i, n in (("domain.name", "domain"), ("hosting.provider", "hosting")) if i in money]
        if "budget.includes" in money:
            en.append(f"{'Does it' if 'budget.amount' in money else 'Does the price'} include the domain and hosting?")
            hi.append("Kya isme domain aur hosting included hai?")
        elif both:
            en.append(f"Who will arrange the {' and '.join(both)}?")
            hi.append(f"{' aur '.join(both).capitalize()} kaun arrange karega?")
        ask(money, " ".join(en), " ".join(hi))

    content = [i for i in ("content.text", "content.images") if i in is_open]
    if content:
        menu = any(re.search(r"\bmenu\b", m.text, re.I) for m in messages if m.role != "system")
        text_en, text_hi = ("list of menu items and prices", "Menu items aur prices ki list") if menu else ("text", "Text")
        if len(content) == 2:
            ask(content, f"Who will give the {text_en}, and the photos?", f"{text_hi} aur photos kaun dega?")
        elif content == ["content.text"]:
            ask(content, f"Who will give the {text_en}?", f"{text_hi} kaun dega?")
        else:
            ask(content, "Who will give the photos?", "Photos kaun dega?")

    final = [i for i in ("approval.person", "revisions.count") if i in is_open]
    if len(final) == 2:
        ask(final, "Who gives the final approval, and how many rounds of changes do you expect?",
            "Final approval kaun dega, aur kitni baar changes chahiye honge?")  # fmt: skip
    elif final == ["approval.person"]:
        ask(final, "Who gives the final approval?", "Final approval kaun dega?")
    elif final:
        ask(final, "How many rounds of changes do you expect?", "Kitni baar changes chahiye honge?")

    if "style.look" in is_open:
        ask(["style.look"], "Can you share one or two websites whose look you like?",
            "Ek do websites bhejiye jinka look aapko pasand hai?")  # fmt: skip
    for i in items:
        if i.id.startswith("other.") and i.id in is_open:
            ask([i.id], f"You wrote “{quotes(i.id)}”. What exactly do you need?",
                f"Aapne likha “{quotes(i.id)}”. Isme exactly kya chahiye?")  # fmt: skip
    return out[:MAX_QUESTIONS]
