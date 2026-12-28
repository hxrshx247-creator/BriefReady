import type { Item } from "../api/client";
import { Question, Tick } from "./icons";

const WORDS = { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing" } as const;

export function StatusLabel({ status, excluded = false }: { status: Item["status"]; excluded?: boolean }) {
  return (
    <span className={`label ${status}`} key={status}>
      {status === "confirmed" && <Tick />}
      {status === "unclear" && <Question />}
      {excluded ? "Not included" : WORDS[status]}
    </span>
  );
}
