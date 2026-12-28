import { useState, type FormEvent, type RefObject } from "react";
import type { ReviewResponse } from "../api/client";
import type { Edits } from "../api/draft";
import type { Toast } from "../App";
import { briefText, OPEN_VALUE, speakerName, type Language } from "../lib/briefText";
import { clock, editMark, groupReason, groupStatus, longDate, sectionName, sourceTag, updatedByReply, type View, type ViewItem } from "../lib/view";
import { CopyButton } from "./CopyButton";
import { Editable } from "./Editable";
import { Pencil } from "./icons";
import { LabelsDialog } from "./LabelsDialog";
import { Block, Status } from "./Status";
import type { SetEdits } from "./Workspace";

interface Props {
  heading: RefObject<HTMLHeadingElement | null>;
  client: string | null;
  review: ReviewResponse;
  view: View;
  edits: Edits;
  setEdits: SetEdits;
  settledBefore: number | null;
  replies: number;
  active: string | null;
  rowId: (itemId: string) => string;
  onShowQuote: (itemId: string) => void;
  language: Language;
  notify: (toast: Toast) => void;
}

const without = <T,>(record: Record<string, T>, key: string) => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));

export function Brief({ heading, client, review, view, edits, setEdits, settledBefore, replies, active, rowId, onShowQuote, language, notify }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const others = view.items.filter((i) => i.decision === null);
  const chatDate = view.messages.find((m) => m.date)?.date;
  const { settled, total } = view.readiness;

  const setItem = (id: string, value: string | null) => {
    setEdits((e) => ({ ...e, items: value === null ? without(e.items, id) : { ...e.items, [id]: value } }));
    setEditing(null);
  };

  const row = (item: ViewItem, explain = false) => (
    <Row
      key={item.id}
      id={rowId(item.id)}
      item={item}
      view={view}
      explain={explain}
      updated={updatedByReply(item, replies)}
      editing={editing === item.id}
      active={active === item.id}
      onEdit={() => setEditing(item.id)}
      onSave={(v) => setItem(item.id, v === item.value ? null : v)}
      onReset={() => setItem(item.id, null)}
      onCancel={() => setEditing(null)}
      onShowQuote={() => onShowQuote(item.id)}
    />
  );

  return (
    <section className="brief" aria-labelledby="brief-title">
      <div className="pane-head">
        <h1 id="brief-title" ref={heading} tabIndex={-1}>
          {client ? `Brief for ${client}` : "Project brief"}
        </h1>
        <CopyButton text={() => briefText(review, edits, language)} notify={notify}>
          Copy brief
        </CopyButton>
      </div>
      <p className="brief-note">
        {settledBefore !== null && (
          <strong>{settledBefore === settled ? `Still ${settled} of ${total} settled after this reply.` : `From ${settledBefore} to ${settled} of ${total} settled after this reply.`}</strong>
        )}{" "}
        {view.messages.filter((m) => m.role !== "system").length === 1 ? "1 message" : `${view.messages.filter((m) => m.role !== "system").length} messages`}
        {chatDate && `, ${longDate(chatDate)}`}. Select any value to edit it. <LabelsDialog />
      </p>

      {view.decisions.map((d, i) => {
        const items = view.items.filter((it) => it.decision === d.key);
        const status = groupStatus(items);
        const reason = groupReason(items, view);
        return (
          <section className="decision" key={d.key} aria-labelledby={`decision-${d.key}`}>
            <Block number={i + 1} status={status} />
            <div className="decision-body">
              <h2 id={`decision-${d.key}`} tabIndex={-1}>
                {sectionName(d)}
              </h2>
              <p className="reason fade" key={reason}>
                {reason}
              </p>
              <ul className="items">{items.map((it) => row(it))}</ul>
            </div>
          </section>
        );
      })}

      <section className="decision plain" aria-labelledby="also-title">
        <div className="decision-body">
          <h2 id="also-title">Also noted</h2>
          <p className="reason">{others.length || edits.addedItems.length ? "Useful to know, but not part of the six decisions." : "Nothing else in the chat. Add anything you agreed elsewhere."}</p>
          <ul className="items">
            {others.map((it) => row(it, true))}
            {edits.addedItems.map((i) => (
              <li className="item" key={i.id}>
                <div className="item-head">
                  <p className="item-label">{i.label}</p>
                </div>
                <div className="item-body">
                  <p className="value-text">{i.value}</p>
                  <p className="yours">
                    <span className="yours-mark" /> Added by you.{" "}
                    <button className="link" aria-label={`Remove ${i.label}`} onClick={() => setEdits((e) => ({ ...e, addedItems: e.addedItems.filter((x) => x.id !== i.id) }))}>
                      Remove
                    </button>
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <AddLine setEdits={setEdits} />
        </div>
      </section>
    </section>
  );
}

interface RowProps {
  id: string;
  item: ViewItem;
  view: View;
  explain: boolean;
  updated: boolean;
  editing: boolean;
  active: boolean;
  onEdit: () => void;
  onSave: (value: string) => void;
  onReset: () => void;
  onCancel: () => void;
  onShowQuote: () => void;
}

function Row({ id, item, view, explain, updated, editing, active, onEdit, onSave, onReset, onCancel, onShowQuote }: RowProps) {
  const disputed = item.reason.code === "contradiction" && item.evidence.length > 1;
  const shown = item.edit ?? item.value;
  return (
    <li className="item" id={id} data-active={active}>
      <div className="item-head">
        <p className="item-label">{item.label}</p>
        <Status key={item.status} status={item.status} excluded={item.excluded} />
      </div>
      <div className="item-body">
        {editing ? (
          <Editable label={item.label} start={shown ?? ""} onSave={onSave} onCancel={onCancel} />
        ) : (
          <button className="value" onClick={onEdit} data-open={shown === null} aria-label={`${item.label}: ${shown ?? OPEN_VALUE}. Edit`}>
            <span>{shown ?? OPEN_VALUE}</span>
            <Pencil />
          </button>
        )}
        {!editing && item.edit !== undefined && (
          <p className="yours">
            <span className="yours-mark" /> {editMark(item)}. {item.lostQuote && `The client’s words say: ${item.value}. `}
            <button className="link" onClick={onReset}>
              {item.lostQuote ? "Use the client’s words" : "Remove my text"}
            </button>
          </p>
        )}
        {updated && (
          <p className="updated">
            <span className="reply-mark" /> Updated from reply
          </p>
        )}
        {explain && item.status === "unclear" && !item.lostQuote && <p className="hint">{item.reason.text}</p>}
        {item.evidence.length > 0 ? (
          <button className="quote" onClick={onShowQuote} aria-pressed={active}>
            {item.evidence.map((e, i) => {
              const m = view.messages.find((x) => x.id === e.messageId)!;
              return (
                <span className="quote-line" key={`${e.messageId}-${e.start}`}>
                  <span className="tag" data-status={active ? item.status : undefined}>
                    {sourceTag(m.id, view.messages)}
                  </span>{" "}
                  <span className="quote-who">
                    {disputed && i === 0 && "Earlier, "}
                    {disputed && i === item.evidence.length - 1 && "Later, "}
                    {speakerName(m)}
                    {m.time && `, ${clock(m.time)}`}
                  </span>{" "}
                  <q>{e.quote}</q>
                </span>
              );
            })}
            <span className="see">See quote</span>
          </button>
        ) : (
          <p className="no-words">No client words found</p>
        )}
      </div>
    </li>
  );
}

function AddLine({ setEdits }: { setEdits: SetEdits }) {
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

  if (!adding)
    return (
      <button className="button outline" onClick={() => setAdding(true)}>
        Add a line
      </button>
    );
  return (
    <form className="add-line" onSubmit={add} onKeyDown={(e) => e.key === "Escape" && setAdding(false)}>
      <label>
        Topic
        <input name="label" required autoFocus maxLength={60} />
      </label>
      <label>
        Details
        <input name="value" required maxLength={300} />
      </label>
      <div className="row">
        <button className="button primary">Add</button>
        <button type="button" className="button plain" onClick={() => setAdding(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
