import type { Decision, Item, Message, ReviewResponse, Unread } from "../api/client";
import type { Edits } from "../api/draft";

/** What the screen shows: the server's answer with the user's edits laid over it.
 *  An edit can take Confirmed away. It can never give it. */
export interface ViewItem extends Item {
  /** The user's words, when they differ from the client's. */
  edit?: string;
  /** Confirmed by the client's words until the user changed it. */
  lostQuote: boolean;
}

export interface View extends Omit<ReviewResponse, "items"> {
  items: ViewItem[];
}

export function applyEdits(review: ReviewResponse, edits: Edits): View {
  const items = review.items.map((item): ViewItem => {
    const text = edits.items[item.id];
    const edit = text === undefined || text === item.value ? undefined : text;
    const lostQuote = edit !== undefined && item.status === "confirmed";
    return lostQuote ? { ...item, edit, lostQuote, status: "unclear", excluded: false } : { ...item, edit, lostQuote };
  });
  const confirmed = new Set(items.filter((i) => i.status === "confirmed").map((i) => i.id));
  const decisions = review.decisions.map((d) => ({ ...d, settled: d.itemIds.every((id) => confirmed.has(id)) }));
  const settled = decisions.filter((d) => d.settled).length;
  return {
    ...review,
    items,
    decisions,
    readiness: { ...review.readiness, settled, status: settled === review.readiness.total ? "ready_to_quote" : "ask_first" },
    deliverables: review.deliverables.filter((d) => confirmed.has(d.itemId)),
  };
}

export type Status = Item["status"];

/** All Confirmed is Confirmed, all Missing is Missing, anything else is Unclear. */
export const groupStatus = (items: { status: Status }[]): Status =>
  items.every((i) => i.status === "confirmed") ? "confirmed" : items.every((i) => i.status === "missing") ? "missing" : "unclear";

const NOUNS: Record<string, string> = {
  "pages.list": "page list",
  "content.text": "text",
  "content.images": "photos",
  "deadline.date": "deadline",
  "domain.name": "domain",
  "hosting.provider": "hosting",
  "budget.amount": "amount",
  "budget.includes": "inclusions",
  "approval.person": "final approval",
  "revisions.count": "rounds of changes",
};

const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const noun = (item: Item) => NOUNS[item.id] ?? lowerFirst(item.label);
export const list = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);

function shortQuote(item: Item, view: View) {
  const fromClient = item.evidence.filter((e) => view.messages.find((m) => m.id === e.messageId)?.role === "client");
  const quote = (fromClient.at(-1) ?? item.evidence.at(-1))?.quote ?? "";
  return `“${quote.length > 36 ? `${quote.slice(0, 35).trimEnd()}…` : quote}”`;
}

function unclearReason(item: ViewItem, view: View): string {
  if (item.lostQuote) return `${noun(item)}: your edit is not in the client’s words`;
  const quote = shortQuote(item, view);
  switch (item.reason.code) {
    case "not_client":
      return new Set(view.messages.filter((m) => m.role === "other").map((m) => m.speaker)).size > 1
        ? `${noun(item)} did not come from the client`
        : `${noun(item)} was your offer`;
    case "soft_reply":
      return `${noun(item)}: ${quote} is not a yes`;
    case "ambiguous_date":
      return quote.endsWith("?”") ? `${quote} was asked, not settled` : `${quote} is not a clear date`;
    case "range_given":
      return `${quote} is a range`;
    case "only_asked":
      return `${noun(item)} was asked about, not settled`;
    case "contradiction":
      return `${noun(item)}: the client said two different things`;
    case "vague_wording":
      return `${noun(item)}: ${quote} is not specific`;
    default:
      return `${noun(item)}: ${quote} leaves details open`;
  }
}

/** One line on why a section has its label. */
export function groupReason(items: ViewItem[], view: View): string {
  const status = groupStatus(items);
  if (status === "missing") return "Not discussed";
  if (status === "confirmed") return "Settled in the client’s own words";
  const unclear = items.filter((i) => i.status === "unclear");
  const missing = items.filter((i) => i.status === "missing");
  const agreed = items.filter((i) => i.status === "confirmed");
  const parts = [
    ...unclear.slice(0, 3).map((i) => unclearReason(i, view)),
    ...(unclear.length > 3 ? [`${unclear.length - 3} more unclear`] : []),
    ...(!unclear.length && agreed.length ? [`${list(agreed.map(noun))} agreed`] : []),
    ...(missing.length ? [`${list(missing.map(noun))} not discussed`] : []),
  ];
  return upperFirst(parts.join("; "));
}

/** An edited chat keeps most of its messages. One shared "ok" does not make two chats the same. */
export function isSameChat(old: Message[], text: string) {
  const said = old.filter((m) => m.role !== "system" && !m.id.startsWith("r"));
  return said.filter((m) => text.includes(m.text)).length * 2 > said.length;
}

/** How many points have each label. */
export function tally(items: { status: Status }[]) {
  const n = { confirmed: 0, unclear: 0, missing: 0 };
  for (const i of items) n[i.status] += 1;
  return n;
}

/** The points whose label a reply changed, in the order of the brief. */
export function changedLabels(before: Pick<ViewItem, "id" | "status">[], now: Pick<ViewItem, "id" | "status">[]) {
  const was = new Map(before.map((i) => [i.id, i.status]));
  return now.flatMap((i) => (was.has(i.id) && was.get(i.id) !== i.status ? [{ id: i.id, was: was.get(i.id)! }] : []));
}

export const tallyText = (items: { status: Status }[]) => {
  const n = tally(items);
  return `${n.confirmed} confirmed, ${n.unclear} unclear, ${n.missing} missing`;
};

/** The client gave more than one answer, and both are quoted. */
export const isDisputed = (item: Item) => item.reason.code === "contradiction" && item.evidence.length > 1;

/** The client's first and last words on a point they changed their mind about. */
export function bothAnswers(item: Item, messages: Message[]) {
  const own = item.evidence.filter((e) => messages.find((m) => m.id === e.messageId)?.role === "client");
  return isDisputed(item) && own.length > 1 ? { earlier: own[0], later: own[own.length - 1] } : null;
}

const KINDS: Record<Unread["kind"], [string, string]> = {
  voice: ["voice note", "voice notes"],
  photo: ["photo", "photos"],
  video: ["video", "videos"],
  document: ["document", "documents"],
  media: ["media message", "media messages"],
  deleted: ["deleted message", "deleted messages"],
  script: ["message not in English letters", "messages not in English letters"],
};

/** "2 voice notes and 1 photo" */
export function unreadText(unread: Unread[]) {
  const counts = new Map<Unread["kind"], number>();
  for (const u of unread) counts.set(u.kind, (counts.get(u.kind) ?? 0) + 1);
  return list([...counts].map(([kind, n]) => `${n} ${KINDS[kind][n === 1 ? 0 : 1]}`));
}

/** Shorter section names for the page. The copied brief keeps the server's. */
const SHORT: Partial<Record<Decision["key"], string>> = { content: "Content", budget: "Budget" };
export const sectionName = (d: Decision) => SHORT[d.key] ?? d.label;

/** The name a message goes by on screen: M3 in the chat, R1 or R1.2 in a reply. */
export function sourceTag(id: string, messages: Message[]) {
  const [part, line] = id.toUpperCase().split(".");
  const lines = line ? messages.filter((m) => m.id.startsWith(`${id.split(".")[0]}.`)).length : 1;
  return lines > 1 ? `${part}.${line}` : part;
}

/** Filling a gap adds words. Changing the client's edits them. */
export const editMark = (item: ViewItem) => (item.lostQuote ? "Edited by you" : "Added by you");

/** Rows whose words come from the newest reply. */
export function updatedByReply(item: Item, replies: number) {
  return replies > 0 && item.evidence.some((e) => e.messageId.startsWith(`r${replies}.`));
}

/** "2026-01-12" as "12 January 2026". */
export const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** "15:05" as "3:05 pm". */
export function clock(time: string) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}
