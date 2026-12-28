import type { Item } from "../api/client";
import { Question, Tick } from "./icons";

export const WORDS = { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing" } as const;
type State = Item["status"];

const Sign = ({ status }: { status: State }) => (status === "confirmed" ? <Tick /> : status === "unclear" ? <Question /> : null);

/** A square and a word. The square is the same shape as the section blocks, at reading size. */
export function Status({ status, excluded = false }: { status: State; excluded?: boolean }) {
  return (
    <span className="status fade" key={status}>
      <span className={`square ${status}`}>
        <Sign status={status} />
      </span>
      {excluded ? "Not included" : WORDS[status]}
    </span>
  );
}

/** The big numbered block. Its colour is the section's status, and the word says it too. */
export function Block({ number, status }: { number: number; status: State }) {
  return (
    <div className={`block ${status}`}>
      <span className="block-number" aria-hidden="true">
        {number}
      </span>
      <span className="block-word fade" key={status}>
        <Sign status={status} />
        {WORDS[status]}
      </span>
    </div>
  );
}
