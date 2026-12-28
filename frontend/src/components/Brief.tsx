import { useState, type FormEvent } from "react";
import type { Item, ReviewResponse } from "../api/client";
import type { Edits } from "../api/draft";
import { OPEN_VALUE, speakerName } from "../lib/briefText";
import { Editable } from "./Editable";
import type { SetEdits } from "./Result";

interface Props {
  review: ReviewResponse;
  edits: Edits;
  setEdits: SetEdits;
  active: string | null;
  onShowQuote: (itemId: string) => void;
}

const GROUPS = [
  { status: "confirmed", title: "Confirmed", about: "The client said it. Their words are attached.", none: "Nothing is confirmed yet." },
  { status: "unclear", title: "Unclear", about: "Mentioned, but not settled.", none: "" },
  { status: "missing", title: "Still missing", about: "Not found in the chat. Ask before you quote.", none: "" },
] as const;

const without = <T,>(record: Record<string, T>, key: string) => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));

export function Brief({ review, edits, setEdits, active, onShowQuote }: Props) {
  const [editing, setEditing] = useState<string | null>(null);

  const setItem = (id: string, value: string | null) => {
    setEdits((e) => ({ ...e, items: value === null ? without(e.items, id) : { ...e.items, [id]: value } }));
    setEditing(null);
  };

  return (
    <section className="brief" aria-labelledby="brief-title">
      <div className="section-head">
        <h2 id="brief-title">Editable brief</h2>
      </div>
      {GROUPS.map((g) => {
        const items = review.items.filter((i) => i.status === g.status);
        if (!items.length && !g.none) return null;
        return (
          <div className="group" key={g.status}>
            <div className="group-head">
              <h3>
                <span className={`pill ${g.status}`}>{g.title}</span>
              </h3>
              <p>{items.length ? g.about : g.none}</p>
            </div>
            <ul className="items">
              {items.map((item) => (
                <Line
                  key={item.id}
                  item={item}
                  review={review}
                  edit={edits.items[item.id]}
                  editing={editing === item.id}
                  active={active === item.id}
                  onEdit={() => setEditing(item.id)}
                  onSave={(v) => setItem(item.id, v)}
                  onCancel={() => setEditing(null)}
                  onShowQuote={() => onShowQuote(item.id)}
                />
              ))}
            </ul>
          </div>
        );
      })}
      <AddedLines edits={edits} setEdits={setEdits} />
    </section>
  );
}

interface LineProps {
  item: Item;
  review: ReviewResponse;
  edit: string | undefined;
  editing: boolean;
  active: boolean;
  onEdit: () => void;
  onSave: (value: string | null) => void;
  onCancel: () => void;
  onShowQuote: () => void;
}

function Line({ item, review, edit, editing, active, onEdit, onSave, onCancel, onShowQuote }: LineProps) {
  const edited = edit !== undefined;
  return (
    <li className="item" data-active={active}>
      <div className="item-top">
        <div className="item-main">
          <p className="item-label">{item.label}</p>
          {editing ? (
            <Editable label={item.label} start={edit ?? item.value ?? ""} onSave={(v) => onSave(v === item.value ? null : v)} onCancel={onCancel} />
          ) : (
            <p className="item-value" data-open={!edited && !item.value}>
              {edit ?? item.value ?? OPEN_VALUE}
              {edited && <span className="yours">Added by you</span>}
            </p>
          )}
          {edited && !editing && (
            <p className="item-note">
              {item.value ? `The client’s words say: ${item.value}. ` : ""}
              <button className="link" onClick={() => onSave(null)}>
                {item.value ? "Use the client’s words" : "Remove my text"}
              </button>
            </p>
          )}
        </div>
        {!editing && (
          <button className="button quiet small" onClick={onEdit} aria-label={`Edit ${item.label}`}>
            Edit
          </button>
        )}
      </div>
      {item.status === "unclear" && <p className="item-note">{item.reason.text}</p>}
      {item.evidence.length > 0 && (
        <button className="quote" onClick={onShowQuote} aria-pressed={active}>
          <span className="quote-lines">
            {item.evidence.map((e) => (
              <span key={`${e.messageId}-${e.start}`}>
                <b>{speakerName(review.messages.find((m) => m.id === e.messageId)!)}:</b> “{e.quote}”
              </span>
            ))}
          </span>
          <i>Show in chat</i>
        </button>
      )}
    </li>
  );
}

function AddedLines({ edits, setEdits }: { edits: Edits; setEdits: SetEdits }) {
  const [adding, setAdding] = useState(false);

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const label = String(form.get("label")).trim();
    const value = String(form.get("value")).trim();
    if (!label || !value) return;
    setEdits((e) => ({ ...e, addedItems: [...e.addedItems, { id: `user.${Date.now()}`, label, value }] }));
    setAdding(false);
  }

  return (
    <div className="group">
      {edits.addedItems.length > 0 && (
        <ul className="items">
          {edits.addedItems.map((i) => (
            <li className="item" key={i.id}>
              <div className="item-top">
                <div className="item-main">
                  <p className="item-label">{i.label}</p>
                  <p className="item-value">
                    {i.value}
                    <span className="yours">Added by you</span>
                  </p>
                </div>
                <button
                  className="button quiet small"
                  aria-label={`Remove ${i.label}`}
                  onClick={() => setEdits((e) => ({ ...e, addedItems: e.addedItems.filter((x) => x.id !== i.id) }))}
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <form className="add-line" onSubmit={add}>
          <label>
            Topic
            <input name="label" required autoFocus maxLength={60} />
          </label>
          <label>
            Details
            <input name="value" required maxLength={300} />
          </label>
          <div className="row">
            <button className="button primary small">Add</button>
            <button type="button" className="button quiet small" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button className="button quiet" onClick={() => setAdding(true)}>
          Add a line to the brief
        </button>
      )}
    </div>
  );
}
