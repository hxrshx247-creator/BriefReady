import type { Item } from "../api/client";
import { Question, Tick } from "./icons";

export const WORDS = { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing" } as const;

/** Tick and word on blue, question mark and word on yellow, or a word in a dashed outline. */
export function Status({ status, excluded = false }: { status: Item["status"]; excluded?: boolean }) {
  return (
    <span className={`label ${status}`} key={status}>
      {status === "confirmed" && <Tick />}
      {status === "unclear" && <Question />}
      {excluded ? "Not included" : WORDS[status]}
    </span>
  );
}
