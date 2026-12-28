import type { Message, ReviewResponse, Span } from "../api/client";
import type { Edits } from "../api/draft";
import { applyEdits, tallyText, unreadText, type ViewItem } from "./view";

export const OPEN_VALUE = "To be confirmed";
export type Language = "en" | "hinglish";

/** "Ravi Sweets", or Client / Other person when the chat has no names. */
export const speakerName = (m: Message) => m.speaker ?? (m.role === "client" ? "Client" : m.role === "system" ? "WhatsApp" : "Someone else");

/** Cut a message at every span edge, so spans can overlap. */
export function cut<T extends Pick<Span, "start" | "end">>(text: string, spans: T[]) {
  const edges = [...new Set([0, text.length, ...spans.flatMap((s) => [s.start, s.end])])].sort((a, b) => a - b);
  return edges.slice(0, -1).map((start, i) => {
    const end = edges[i + 1];
    return { text: text.slice(start, end), start, spans: spans.filter((s) => s.start <= start && end <= s.end) };
  });
}

/** Confirmed points only, so a point the user has rewritten drops off. */
export const shownDeliverables = (review: ReviewResponse, edits: Edits) => [
  ...applyEdits(review, edits).deliverables
    .filter((d) => !edits.deliverables[d.id]?.removed)
    .map((d) => {
      const edit = edits.deliverables[d.id];
      return { id: d.id, text: edit?.text ?? d.text, done: edit?.done ?? false, yours: edit?.text !== undefined, added: false };
    }),
  ...edits.addedDeliverables.map((d) => ({ ...d, yours: true, added: true })),
];

const yours = (is: boolean, added = true) => (is ? ` (${added ? "added" : "edited"} by you)` : "");

export function checklistText(review: ReviewResponse, edits: Edits) {
  return shownDeliverables(review, edits)
    .map((d) => `[${d.done ? "x" : " "}] ${d.text}${yours(d.yours, d.added)}`)
    .join("\n");
}

/** Goes to the client, so it carries no notes about who edited what. */
export function questionsText(review: ReviewResponse, edits: Edits, language: Language) {
  return review.questions.map((q, i) => `${i + 1}. ${edits.questions[q.id]?.[language] ?? q.text[language]}`).join("\n");
}

export function briefText(review: ReviewResponse, edits: Edits, language: Language) {
  const view = applyEdits(review, edits);
  const messages = new Map(review.messages.map((m) => [m.id, m]));
  const line = (item: ViewItem, withQuote: boolean) => {
    const quotes = item.evidence.map((e) => `   ${speakerName(messages.get(e.messageId)!)}: “${e.quote}”`);
    return [`- ${item.label}: ${item.edit ?? item.value ?? OPEN_VALUE}${yours(item.edit !== undefined, !item.lostQuote)}`, ...(withQuote ? quotes : [])].join("\n");
  };
  const pick = (test: (i: ViewItem) => boolean, withQuote = true) =>
    view.items
      .filter(test)
      .map((i) => line(i, withQuote))
      .join("\n");

  const sections: [string, string][] = [
    ["CONFIRMED", pick((i) => i.status === "confirmed" && !i.excluded)],
    ["NOT INCLUDED", pick((i) => i.excluded)],
    ["UNCLEAR", pick((i) => i.status === "unclear")],
    ["STILL MISSING", pick((i) => i.status === "missing", false)],
    ["NOT READ", review.unread?.length ? `- ${unreadText(review.unread)}. Check them yourself.` : ""],
    ["ADDED BY YOU", edits.addedItems.map((i) => `- ${i.label}: ${i.value}`).join("\n")],
    ["DELIVERABLES", checklistText(review, edits)],
    ["QUESTIONS FOR THE CLIENT", questionsText(review, edits, language)],
    ["ORIGINAL REQUEST", review.messages.map((m) => (m.speaker ? `${m.speaker}: ${m.text}` : m.text)).join("\n")],
  ];
  return [
    `PROJECT BRIEF\n${view.readiness.status === "ready_to_quote" ? "Ready to quote" : "Ask first"}: ${tallyText(view.items)}`,
    ...sections.filter(([, body]) => body).map(([title, body]) => `${title}\n${body}`),
  ].join("\n\n");
}
