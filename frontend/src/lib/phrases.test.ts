import { expect, test } from "vitest";
import { spotPhrases } from "./phrases";

const risky = (text: string) => spotPhrases(text).filter((p) => p.meaning).map((p) => p.text);

test("finds each risky phrase and keeps every character", () => {
  const text = "Kal tak kar do, simple sa. Zomato jaisa, baad mein dekhte hain";
  expect(risky(text)).toEqual(["Kal", "simple sa", "Zomato jaisa", "baad mein", "dekhte hain"]);
  expect(spotPhrases(text).map((p) => p.text).join("")).toBe(text);
});

test("leaves firm words and parts of words alone", () => {
  expect(risky("Budget ₹10,000 final. Home, menu, contact. Kalyan branch")).toEqual([]);
});
