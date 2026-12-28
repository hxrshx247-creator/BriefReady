import { useLayoutEffect, useState } from "react";
import { changedLabels, tally, type Status, type View, type ViewItem } from "../lib/view";
import { Question, Tick } from "./icons";
import { WORDS } from "./Status";
import { calm } from "./Workspace";

/** When each changed point turns after a reply. The labels in review.css (--wait) keep the same time. */
const FIRST_MS = 900;
const EACH_MS = 300;

/** "9 confirmed, 0 unclear, 2 missing". Each count leads to the first point it counts.
 *  After a reply the numbers start from the old brief and move as each point turns. */
export function Counts({ items, before, onJump }: { items: ViewItem[]; before: View | null; onJump: (status: Status) => void }) {
  const changed = before ? changedLabels(before.items, items) : [];
  const [turned, setTurned] = useState(0);

  useLayoutEffect(() => {
    if (!before) return;
    const total = changed.length;
    setTurned(calm() ? Infinity : 0);
    if (calm()) return;
    const timers = Array.from({ length: total }, (_, i) => window.setTimeout(setTurned, FIRST_MS + i * EACH_MS, i + 1 < total ? i + 1 : Infinity));
    return () => timers.forEach((t) => window.clearTimeout(t));
    // Only a new reply starts the count again, never an edit.
  }, [before]);

  const waiting = new Map(changed.slice(turned).map((c) => [c.id, c.was]));
  const n = tally(items.map((i) => ({ status: waiting.get(i.id) ?? i.status })));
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
