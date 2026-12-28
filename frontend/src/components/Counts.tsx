import { tally, type Status, type ViewItem } from "../lib/view";
import { Question, Tick } from "./icons";
import { WORDS } from "./Status";

/** "9 Confirmed, 0 Unclear, 2 Missing". Each count leads to the first point it counts. */
export function Counts({ items, onJump }: { items: ViewItem[]; onJump: (status: Status) => void }) {
  const n = tally(items);
  return (
    <div className="counts" role="group" aria-label="Points in this brief">
      {(["confirmed", "unclear", "missing"] as const).map((status) => (
        <button key={status} onClick={() => onJump(status)} disabled={!n[status]}>
          <span className={`label ${status}`} key={n[status]}>
            {status === "confirmed" && <Tick />}
            {status === "unclear" && <Question />}
            {n[status]} {WORDS[status].toLowerCase()}
          </span>
        </button>
      ))}
    </div>
  );
}
