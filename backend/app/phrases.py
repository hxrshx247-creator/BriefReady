"""The phrase list: every word the rules know. Add phrases here, not in claims.py."""

import re


def rx(pattern: str) -> re.Pattern:
    return re.compile(rf"(?<!\w)(?:{pattern})(?!\w)", re.I)


# ---------- how firmly something is said ----------

NO = r"nahi+n?|nahe+n|nai|mat"
SOFT = rx(
    r"dekhte (?:hain?|hai|h)|dekh(?:enge|te|unga|ungi)|dekh lenge|we(?:'|’)?ll see|we will see|let(?:'|’)?s see"
    r"|soch(?:te|enge|unga|ungi|na|ke|kar|lenge)(?: hain?)?|think about it|let me think|let you know"
    r"|baad (?:mein|me|main)|later|maybe|may be|shaya+d|perhaps|might|probably|possibly|not sure"
    r"|pata nahi+n?|ho sakta (?:hai|h)|(?:bata(?:t[aei]|unga|ungi|enge|ta hu)|batate hain?)"
    r"|confirm kar(?:ke|unga|ungi|enge)|not decided|undecided|decide nahi+n?|tbd|to be decided"
    r"|agar|if possible|if the budget allows|if budget allows|ho sake to?h?|optional|nice to have|ideally"
    r"|puch(?:na|unga|ungi|ke|kar)|pooch(?:na|unga|ungi|ke|kar)|ask my|check with|i think|i guess"
)
NEGATIVE = rx(
    NO + r"|not|don(?:'|’)?t|do not|doesn(?:'|’)?t|does not|won(?:'|’)?t|no|without|skip|remove|cancel"
    r"|hata (?:do|dena)|rehne do|zaroorat nahi+n?|avoid|never"
)
DEMAND = rx(
    r"zar+u*o*ri|chah?[ie]+y?[ea]h?|cha?hiy?e|chaiye|need(?:s|ed)?|want(?:s|ed)?|require[ds]?|must|should|add|includ(?:e|ing)|with"
    r"|hon[ai]|rakh(?:na|o|do)|dal(?:na|o|do)|daal (?:do|dena)|laga(?:o|na| do| dena)|kar (?:do|dena)"
    r"|bana(?:o|na|ni|wana|wani| do| dena| dijiye)?|build|make|create|design|develop|please|plz|pls"
    r"|dikh\w+|looking for|would like|has to|have to|bhi|essential"
)
# A clause that can stand by itself, so it does not borrow its meaning from a neighbour.
VERB = rx(
    DEMAND.pattern[len(r"(?<!\w)(?:") : -len(r")(?!\w)")]
    + r"|hai|hain|h|is|are|will|dunga|dungi|denge|doonga|doongi|karna|lena|lunga|included|fixed|final"
)
REQUEST_QUESTION = re.compile(
    r"^\W*(?:hi|hello|hey|namaste|sir|bhai|please|kya aap)?\W*(?:can|could|would|will) you (?:please |kindly )?"
    r"(?:also )?(?:help me )?(?:make|build|create|design|develop|add|include)\b",
    re.I,
)
QUESTION_WORD = re.compile(
    r"^\W*(?:aur |and |so |ok )?(?:what|when|who|how|which|why|is|are|do|does|did|can|could|will|would|should|shall)\b"
    r"|(?<!\w)(?:kya|kitn[aei]|kab|kaun|kon|kaise|kahan?|kyun?)(?!\w)",
    re.I,
)

YES = re.compile(
    r"^\W*(?:(?:ok(?:ay)?|ji|theek hai|thik hai|accha|great|cool)\W+)?"
    r"(?:ha+n?(?: ?ji)?|ji ha+n?|yes+|yep|yeah|yup|bilkul|done|sure|confirm(?:ed)?|final|agreed?|perfect|pakka|absolutely)(?!\w)",
    re.I,
)
WEAK_YES = re.compile(
    r"^\W*(?:👍|🙏|ok+(?:ay)?|k|theek (?:hai|h)|thik (?:hai|h)|accha|acha|achha|hmm+|fine|great|cool|noted|sahi (?:hai|h)|no (?:problem|issue)s?)(?!\w)",
    re.I,
)
# "Rehne do": the client takes something back, or turns an offer down.
_TAKE_BACK = (
    r"(?:ab )?rehne (?:do|dijiye|de|dena)|chh?od+(?:o| do| dijiye)|leave it|drop it|skip it|forget it|scrap (?:it|that)|cancel(?: (?:it|that|karo|kar do))?"
    r"|hata (?:do|dena|dijiye)|remove it|mat (?:karo|karna|lagao|banao)|not now|(?:ab )?(?:nahi+n?|nai) chah?iye(?: ab)?"
)
TAKE_BACK = re.compile(rf"^\W*(?:(?:ok(?:ay)?|accha|acha|arre|actually|phir|fir|toh?|nahi+n?|no|sorry|bhai|sir|usko|isko|wo|woh|ye|yeh|that|then)\W+)*(?:{_TAKE_BACK})(?!\w)", re.I)
REFUSAL = re.compile(rf"^\W*(?:nahi+n?|nai|no+|nope|na)(?!\w)(?! (?:problem|issue))|{TAKE_BACK.pattern}", re.I)
BUT = rx(r"but|lekin|magar|par|except|only if|agar|if")
EITHER_OR = rx(r"ya|or")

# ---------- risky phrases (Kal Check): pattern, meaning ----------

RISKY: list[tuple[re.Pattern, str]] = [
    (rx(r"kal"), "Can mean yesterday or tomorrow. Ask for a date."),
    (rx(r"parso+n?"), "Can mean two days ago or two days from now. Ask for a date."),
    (
        rx(r"jaldi(?: se jaldi)?|jald se jald|asap|a\.s\.a\.p|quick(?:ly)?|soon|urgent(?:ly)?|fast"),
        "Not a date. Ask for one.",
    ),
    (rx(r"dekhte (?:hain?|h)|dekhenge|dekh lenge|we(?:'|’)?ll see"), "Means “we’ll see”. It does not settle anything."),
    (rx(r"sochte (?:hain?|h)|sochenge|soch ke bata\w*"), "Means “we’ll think about it”. It does not settle anything."),
    (rx(r"baad (?:mein|me)|later"), "Means “later”, with no date and no yes."),
    (rx(r"shaya+d|maybe"), "Means “maybe”. It is not a yes."),
    (rx(r"simple(?: s[ai])?"), "Does not say what to leave out."),
    (
        rx(r"modern|professional|premium|clean|minimal(?:ist(?:ic)?)?|sleek|trendy|fancy|classy|stylish|elegant|attractive|unique|beautiful|sundar|mast|eye.?catching|user.?friendly|acch?[ai] s[ai]|nice looking|good looking"),
        "Means something different to each person. Ask for an example.",
    ),
    (
        rx(r"like (?:this|that) (?:web ?site|site|one|link)|(?:like(?: this)?|similar to)\W{0,3}(?:https?://|www\.)\S+|model(?:l)?ed (?:up)?on|like (?:zomato|swiggy|amazon|flipkart|apple|myntra|instagram|netflix|blinkit|uber|ola|airbnb)|(?!(?:ais|wais|kais|jais)[ai]\b)\w+ jais[ai]"),
        "Could mean the look, or everything that site can do. Ask which part.",
    ),
    (rx(r"ache se|acche se|achhe se"), "Means “nicely”. There is no agreed standard."),
]
STYLE_MEANINGS = {RISKY[7][1], RISKY[8][1], RISKY[9][1], RISKY[10][1]}

# ---------- features: slug, label, pattern ----------

FEATURES: list[tuple[str, str, re.Pattern]] = [
    ("online_ordering", "Online ordering", rx(r"online[ -]order(?:s|ing)?|order(?:ing)? online|ordering(?: system)?|order (?:system|option|button)|place orders?")),
    ("online_payment", "Online payment", rx(r"online (?:fees? )?payments?|payment gateway|payment option|payment gateways|razorpay|stripe|paypal|payments? online|accept payments?")),
    ("online_store", "Online store", rx(r"e-?commerce|shopping carts?|add to cart|online (?:retail )?(?:store|shop)|(?<!-)cart")),
    ("booking", "Online booking", rx(r"(?:online |table |appointment )?booking(?: system| form)?|appointments?|book online|reservations?")),
    ("whatsapp_button", "WhatsApp button", rx(r"whats ?app (?:button|chat|link|icon)")),
    ("contact_form", "Contact form", rx(r"(?:contact|enquiry|inquiry|lead) form")),
    ("admission_form", "Admission form", rx(r"admission form|online admissions?")),
    ("event_calendar", "Event calendar", rx(r"(?:event )?calendar")),
    ("cash_on_delivery", "Cash on delivery", rx(r"cod|cash on delivery")),
    ("map", "Location map", rx(r"(?:google |location )?maps?")),
    ("gallery", "Photo gallery", rx(r"(?:photo |image )?gallery")),
    ("login", "Login", rx(r"log ?in(?: system)?|sign ?up|user accounts?")),
    ("admin_panel", "Admin panel", rx(r"(?<!sys )(?<!system )admin(?: panel)?(?! (?:tasks?|work|assistant|jobs?|staff|support))|dashboard|cms(?! pages?)")),
    ("delivery", "Home delivery", rx(r"home delivery|delivery (?:option|system|tracking)")),
    ("seo", "Search engine setup", rx(r"seo|google (?:search|ranking|pe rank)")),
    ("logo", "Logo design", rx(r"logo")),
    ("second_language", "Second language", rx(r"multi-?lingual|bilingual|multi-?language|two languages|hindi version|(?:hindi|tamil|telugu|marathi|bengali|kannada) (?:mein|me) bhi")),
    ("social_links", "Social media links", rx(r"social media (?:links?|icons?)|insta(?:gram)? (?:links?|feed)|facebook link")),
    ("reviews", "Customer reviews", rx(r"testimonials?|customer reviews?")),
    ("live_chat", "Live chat", rx(r"live chat|chat ?bot")),
    ("mobile_friendly", "Works on phones", rx(r"mobile[ -]?(?:friendly|compatible|responsive)|(?<!location )responsive|(?:works?|open|khul\w*|chal\w*) (?:well )?on (?:mobiles?|phones?)(?: phones?)?|(?:mobile|phone) (?:pe|par) (?:bhi )?(?:chal\w*|khul\w*|sahi)")),
]

PAGE_NAMES = rx(
    r"home ?page|home|menu|contact(?: us)?|about(?: us)?|gallery|services?|classes|courses|products?|blog|pricing"
    r"|testimonials|reviews|faqs?|team|portfolio|booking|location|events|admissions?|fees|results|faculty|catalog(?:ue)?"
    r"|offers|rooms|doctors|careers|shop|order|projects|treatments|packages|timetable|batches"
)
ANCHOR_PAGES = rx(r"home ?page|home|contact(?: us)?|about(?: us)?")

NUMBER_WORDS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "ten": 10,
    "ek": 1, "do": 2, "teen": 3, "char": 4, "chaar": 4, "paanch": 5, "panch": 5, "single": 1,
}  # fmt: skip
NUM = r"\d{1,3}|" + "|".join(NUMBER_WORDS)

MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
          "October", "November", "December"]  # fmt: skip
MONTH = r"jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?"

I_WORDS = r"main|mai|hum|i|we|i(?:'|’)?ll|we(?:'|’)?ll|mera|meri|mere|my|hamara|hamari|hamare|humara|humari|humare|khud"
YOU_WORDS = r"aap|ap|tu|tum hi|aapka|aapki|aapke|apka|tum|you|your|yours|you(?:'|’)?ll|freelancer"
