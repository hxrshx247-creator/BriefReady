import { describe, expect, it } from "vitest";
import type { ReviewResponse } from "../api/client";
import { emptyEdits } from "../api/draft";
import ready from "../../../contract/fixtures/coaching-ready.json";
import replied from "../../../contract/fixtures/sweet-shop-reply.json";
import shop from "../../../contract/fixtures/sweet-shop.json";
import { briefText, checklistText } from "./briefText";
import { applyEdits, changedLabels, clock, groupReason, groupStatus, isSameChat, sourceTag, tallyText, unreadText, updatedByReply } from "./view";

const load = (f: { review: unknown }) => f.review as ReviewResponse;
const groups = (review: ReviewResponse, edits = emptyEdits()) => {
  const view = applyEdits(review, edits);
  return view.decisions.map((d) => {
    const items = view.items.filter((i) => i.decision === d.key);
    return [groupStatus(items), groupReason(items, view)];
  });
};
const edited = (id: string, value: string) => ({ ...emptyEdits(), items: { [id]: value } });

describe("sections", () => {
  it("gives Ravi Sweets the labels and reasons in the UI spec", () => {
    expect(groups(load(shop))).toEqual([
      ["unclear", "Online ordering: “Dekhte hain” is not a yes"],
      ["unclear", "Photos agreed; text not discussed"],
      ["unclear", "“Kal tak ho jayega?” was asked, not settled"],
      ["unclear", "Hosting was your offer; domain not discussed"],
      ["unclear", "“Budget 8-10k” is a range; inclusions not discussed"],
      ["missing", "Not discussed"],
    ]);
  });

  it("agrees with the server's count when nothing is edited", () => {
    for (const f of [shop, replied, ready]) {
      const review = load(f);
      expect(applyEdits(review, emptyEdits()).readiness).toEqual(review.readiness);
      expect(groups(review).filter(([s]) => s === "confirmed")).toHaveLength(review.readiness.settled);
    }
  });
});

describe("edits", () => {
  it("take Confirmed away from the point, its section, the count and the checklist", () => {
    const edits = edited("pages.list", "Home, Shop");
    const view = applyEdits(load(ready), edits);
    expect(view.items.find((i) => i.id === "pages.list")).toMatchObject({ status: "unclear", lostQuote: true, edit: "Home, Shop" });
    expect(view.readiness).toMatchObject({ settled: 5, status: "ask_first" });
    expect(view.deliverables.some((d) => d.itemId === "pages.list")).toBe(false);
    expect(checklistText(load(shop), edits)).toBe("");
    expect(briefText(load(shop), edits, "en").split("UNCLEAR")[1]).toContain("- Pages: Home, Shop (edited by you)");
  });

  it("never confirm an open point", () => {
    const view = applyEdits(load(shop), edited("domain.name", "ravisweets.in"));
    expect(view.items.find((i) => i.id === "domain.name")?.status).toBe("missing");
    expect(view.readiness.settled).toBe(0);
  });

  it("count as nothing when they repeat the client's value", () => {
    expect(applyEdits(load(shop), edited("pages.list", "Home, Menu, Contact")).items[0]).toMatchObject({ status: "confirmed", edit: undefined });
  });
});

it("marks only rows the newest reply speaks to", () => {
  const items = load(replied).items.filter((i) => updatedByReply(i, 1)).map((i) => i.id);
  expect(items).toContain("deadline.date");
  expect(items).not.toContain("pages.list");
});

it("names sources the way the chat shows them", () => {
  const { messages } = load(replied);
  expect(sourceTag("m3", messages)).toBe("M3");
  const inReply = messages.filter((m) => m.id.startsWith("r1.")).length;
  expect(sourceTag("r1.1", messages)).toBe(inReply > 1 ? "R1.1" : "R1");
});

it("reads times", () => {
  expect(["00:05", "12:00", "15:30"].map(clock)).toEqual(["12:05 am", "12:00 pm", "3:30 pm"]);
});

describe("counts and notes", () => {
  it("counts every point by its label", () => {
    expect(tallyText(load(shop).items)).toBe("2 confirmed, 4 unclear, 5 missing");
    expect(tallyText(load(replied).items)).toBe("9 confirmed, 0 unclear, 2 missing");
  });

  it("lists the points a reply changed, with their old label", () => {
    const changed = changedLabels(load(shop).items, load(replied).items);
    expect(changed).toHaveLength(7);
    expect(changed.filter((c) => c.was === "unclear")).toHaveLength(4);
    expect(changedLabels(load(shop).items, load(shop).items)).toEqual([]);
  });

  it("names what could not be read", () => {
    expect(unreadText([{ messageId: "m1", kind: "voice" }, { messageId: "m2", kind: "photo" }, { messageId: "m3", kind: "voice" }])).toBe("2 voice notes and 1 photo");
  });

  it("knows an edited chat from a new one that shares a line", () => {
    const { messages } = load(shop);
    const text = messages.map((m) => m.text).join("\n");
    expect(isSameChat(messages, `${text}\nok`)).toBe(true);
    expect(isSameChat(messages, "Website chahiye\nDekhte hain")).toBe(false);
  });
});
