import type { View } from "../lib/view";
import { groupStatus, sectionName } from "../lib/view";
import { WORDS } from "./Status";

/** Six squares: where each decision stands, and the way to it. */
export function DecisionMap({ view, onJump }: { view: View; onJump: (key: string) => void }) {
  return (
    <nav className="map" aria-label="The six decisions">
      {view.decisions.map((d, i) => {
        const status = groupStatus(view.items.filter((it) => it.decision === d.key));
        const label = `${sectionName(d)}: ${WORDS[status]}`;
        return (
          <button key={d.key} onClick={() => onJump(d.key)} aria-label={`${i + 1}. ${label}`} title={label}>
            <span className={`square ${status}`}>{i + 1}</span>
          </button>
        );
      })}
    </nav>
  );
}
