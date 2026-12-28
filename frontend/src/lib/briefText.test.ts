import { describe, expect, it } from "vitest";
import type { ReviewResponse } from "../api/client";
import { emptyEdits } from "../api/draft";
import emoji from "../../../contract/fixtures/coaching-ready.json";
import reply from "../../../contract/fixtures/sweet-shop-reply.json";
import shop from "../../../contract/fixtures/sweet-shop.json";
import { briefText, checklistText, cut, questionsText } from "./briefText";

const load = (f: { review: unknown }) => f.review as ReviewResponse;

describe("copied text", () => {
  it("keeps confirmed, unclear and missing apart, with quotes and the original", () => {
    const text = briefText(load(shop), emptyEdits(), "hinglish");
    const order = ["Ask first: 2 confirmed, 4 unclear, 5 missing", "CONFIRMED", "UNCLEAR", "STILL MISSING", "DELIVERABLES", "QUESTIONS FOR THE CLIENT", "ORIGINAL REQUEST"];
    const at = order.map((o) => text.indexOf(o));
    expect(at.every((p) => p >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(text).toContain("- Online ordering: To be confirmed\n   Harsha: “Online ordering bhi chahiye?”\n   Ravi Sweets: “Dekhte hain”");
    expect(text).toContain("Ravi Sweets: Budget 8-10k");
    expect(text).not.toContain("NOT INCLUDED");
  });

  it("marks the user's words and never changes the count", () => {
    const edits = { ...emptyEdits(), items: { "deadline.date": "25 January" }, deliverables: { "d.pages.list.menu": { removed: true }, "d.pages.list.home": { done: true } } };
    const text = briefText(load(shop), edits, "en");
    expect(text).toContain("- Deadline: 25 January (added by you)");
    expect(text).toContain("2 confirmed, 4 unclear, 5 missing");
    expect(checklistText(load(shop), edits)).toBe("[x] Home page\n[ ] Contact page");
  });

  it("lists a refused feature apart from the confirmed ones", () => {
    const text = briefText(load(reply), emptyEdits(), "en");
    expect(text.split("NOT INCLUDED")[1]).toMatch(/^\n- Online ordering: Not included/);
  });

  it("numbers the questions so numbered replies match", () => {
    const edits = { ...emptyEdits(), questions: { "q.deadline.date": { en: "When?" } } };
    expect(questionsText(load(shop), edits, "en").split("\n")[0]).toBe("1. When?");
    expect(questionsText(load(shop), edits, "hinglish")).toMatch(/^1\. Poori website/);
  });
});

describe("cut", () => {
  it("rebuilds the message and finds every quote, emoji included", () => {
    const review = load(emoji);
    for (const m of review.messages) {
      const spans = review.items.flatMap((i) => i.evidence).filter((e) => e.messageId === m.id);
      const pieces = cut(m.text, spans);
      expect(pieces.map((p) => p.text).join("")).toBe(m.text);
      for (const s of spans) expect(pieces.filter((p) => p.spans.includes(s)).map((p) => p.text).join("")).toBe(s.quote);
    }
  });
});
