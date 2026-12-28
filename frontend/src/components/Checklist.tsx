import { useState, type FormEvent } from "react";
import type { ReviewResponse } from "../api/client";
import type { Edits } from "../api/draft";
import { checklistText, shownDeliverables } from "../lib/briefText";
import { Editable } from "./Editable";
import type { SetEdits } from "./Result";

interface Props {
  review: ReviewResponse;
  edits: Edits;
  setEdits: SetEdits;
  copy: (text: string, what: string) => void;
}

type Row = ReturnType<typeof shownDeliverables>[number];

export function Checklist({ review, edits, setEdits, copy }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState("");
  const rows = shownDeliverables(review, edits);
  const removed = review.deliverables.filter((d) => edits.deliverables[d.id]?.removed);

  const change = (row: Row, patch: { text?: string; done?: boolean; removed?: boolean }) =>
    setEdits((e) =>
      row.added
        ? { ...e, addedDeliverables: e.addedDeliverables.flatMap((d) => (d.id !== row.id ? [d] : patch.removed ? [] : [{ ...d, ...patch }])) }
        : { ...e, deliverables: { ...e.deliverables, [row.id]: { ...e.deliverables[row.id], ...patch } } },
    );

  function add(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    setEdits((e) => ({ ...e, addedDeliverables: [...e.addedDeliverables, { id: `user.${Date.now()}`, text: text.trim(), done: false }] }));
    setText("");
  }

  return (
    <section className="checklist" aria-labelledby="checklist-title">
      <div className="section-head">
        <h2 id="checklist-title">Deliverables checklist</h2>
        {rows.length > 0 && (
          <button className="button primary" onClick={() => copy(checklistText(review, edits), "Checklist")}>
            Copy checklist
          </button>
        )}
      </div>
      <p className="hint">{rows.length ? "Only confirmed points are listed. Unclear ones join when the client settles them." : "Nothing is confirmed yet, so there is nothing to deliver. Points join when the client settles them."}</p>
      <ul>
        {rows.map((row) => (
          <li key={row.id}>
            {editing === row.id ? (
              <Editable
                label="Deliverable"
                start={row.text}
                onCancel={() => setEditing(null)}
                onSave={(v) => {
                  if (v !== row.text) change(row, { text: v });
                  setEditing(null);
                }}
              />
            ) : (
              <>
                <label>
                  <input type="checkbox" checked={row.done} onChange={(e) => change(row, { done: e.target.checked })} />
                  <span>
                    {row.text}
                    {row.yours && <span className="yours">Added by you</span>}
                  </span>
                </label>
                <span className="row">
                  <button className="button quiet small" aria-label={`Edit ${row.text}`} onClick={() => setEditing(row.id)}>
                    Edit
                  </button>
                  <button className="button quiet small" aria-label={`Remove ${row.text}`} onClick={() => change(row, { removed: true })}>
                    Remove
                  </button>
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
      {removed.length > 0 && (
        <button
          className="link"
          onClick={() => setEdits((e) => ({ ...e, deliverables: Object.fromEntries(Object.entries(e.deliverables).map(([id, d]) => [id, { ...d, removed: false }])) }))}
        >
          Put back {removed.length === 1 ? "1 removed item" : `${removed.length} removed items`}
        </button>
      )}
      <form className="add-deliverable" onSubmit={add}>
        <label htmlFor="new-deliverable">Add a deliverable</label>
        <div className="row">
          <input id="new-deliverable" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} />
          <button className="button quiet">Add</button>
        </div>
      </form>
    </section>
  );
}
