import { useState, type FormEvent, type RefObject } from "react";
import type { ReviewResponse } from "../api/client";
import type { Edits } from "../api/draft";
import type { Toast } from "../App";
import { briefText, OPEN_VALUE, questionsText, speakerName, type Language } from "../lib/briefText";
import { clock, editMark, groupReason, isDisputed, longDate, sectionName, sourceTag, updatedByReply, type View, type ViewItem } from "../lib/view";
import { CopyButton } from "./CopyButton";
import { Editable } from "./Editable";
import { Pencil } from "./icons";
import { LabelsDialog } from "./LabelsDialog";
import { Status, WORDS } from "./Status";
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
  onShowRow: (itemId: string) => void;
  language: Language;
  notify: (toast: Toast) => void;
}

const without = <T,>(record: Record<string, T>, key: string) => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));

export function Brief({ heading, client, review, view, edits, setEdits, settledBefore, replies, active, rowId, onShowQuote, onShowRow, language, notify }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const others = view.items.filter((i) => i.decision === null);
  const chatDate = view.messages.find((m) => m.date)?.date;
  const { settled, total } = view.readiness;
  const questions = review.questions.length;
  const clashes = view.items.filter((i) => i.status === "unclear" && isDisputed(i));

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
        {chatDate && `, ${longDate(chatDate)}`}. Select any point to see the words behind it. <LabelsDialog />
      </p>

      {(clashes.length > 0 || questions > 0) && (
        <ul className="first">
          {clashes.map((item) => (
            <li key={item.id}>
              <div>
                <h2>{client ?? "The client"} gave two different answers</h2>
                <p>
                  {item.label}: {item.evidence.map((e, i) => `${i ? "then " : ""}${sourceTag(e.messageId, view.messages)} “${e.quote}”`).join(", ")}
                </p>
              </div>
              <button className="button outline" onClick={() => onShowRow(item.id)} aria-label={`Show both answers about ${item.label}`}>
                Show both
              </button>
            </li>
          ))}
          {questions > 0 && (
            <li>
              <div>
                <h2>Next: ask {questions === 1 ? "1 question" : `${questions} questions`}</h2>
                <p>Paste them in WhatsApp, then add the client’s answer here.</p>
              </div>
              <CopyButton kind="primary" text={() => questionsText(review, edits, language)} notify={notify}>
                Copy questions for WhatsApp
              </CopyButton>
            </li>
          )}
        </ul>
      )}

      {view.decisions.map((d, i) => {
        const items = view.items.filter((it) => it.decision === d.key);
        const reason = groupReason(items, view);
        return (
          <section className="decision" key={d.key} aria-labelledby={`decision-${d.key}`}>
            <h2 id={`decision-${d.key}`} tabIndex={-1}>
              <span>{i + 1}</span> {sectionName(d)}
            </h2>
            <p className="reason fade" key={reason}>
              {reason}
            </p>
            <ul className="items">{items.map((it) => row(it))}</ul>
          </section>
        );
      })}

      <section className="decision plain" aria-labelledby="also-title">
        <h2 id="also-title">Also noted</h2>
        <p className="reason">{others.length || edits.addedItems.length ? "Useful to know, but not part of the six decisions." : "Nothing else in the chat. Add anything you agreed elsewhere."}</p>
        <ul className="items">
          {others.map((it) => row(it, true))}
          {edits.addedItems.map((i) => (
            <li className="item" key={i.id}>
              <p className="item-label">{i.label}</p>
              <div className="item-body">
                <p className="value-text">{i.value}</p>
                <p className="yours">
                  Added by you.{" "}
                  <button className="link" aria-label={`Remove ${i.label}`} onClick={() => setEdits((e) => ({ ...e, addedItems: e.addedItems.filter((x) => x.id !== i.id) }))}>
                    Remove
                  </button>
                </p>
              </div>
            </li>
          ))}
        </ul>
        <AddLine setEdits={setEdits} />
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
  const disputed = isDisputed(item);
  const quoted = item.evidence.length > 0;
  const shown = item.edit ?? item.value;
  return (
    <li className="item" id={id} data-active={active}>
      <p className="item-label">{item.label}</p>
      {quoted ? (
        <button className="item-status" onClick={onShowQuote} aria-label={`${item.excluded ? "Not included" : WORDS[item.status]}. Show the words behind ${item.label}`}>
          <Status status={item.status} excluded={item.excluded} />
        </button>
      ) : (
        <span className="item-status">
          <Status status={item.status} excluded={item.excluded} />
        </span>
      )}
      <div className="item-body">
        {editing ? (
          <Editable label={item.label} start={shown ?? ""} onSave={onSave} onCancel={onCancel} />
        ) : (
          <div className="value-row">
            {quoted ? (
              <button className="value" onClick={onShowQuote} data-open={shown === null} aria-label={`${item.label}: ${shown ?? OPEN_VALUE}. Show the words behind it`}>
                <span>{shown ?? OPEN_VALUE}</span>
              </button>
            ) : (
              <p className="value" data-open={shown === null}>
                <span>{shown ?? OPEN_VALUE}</span>
              </p>
            )}
            <button className="edit" onClick={onEdit} aria-label={`Edit ${item.label}`} title="Edit">
              <Pencil />
            </button>
          </div>
        )}
        {!editing && item.edit !== undefined && (
          <p className="yours">
            {editMark(item)}. {item.lostQuote && `The client’s words say: ${item.value}. `}
            <button className="link" onClick={onReset}>
              {item.lostQuote ? "Use the client’s words" : "Remove my text"}
            </button>
          </p>
        )}
        {updated && (
          <p className="updated">Updated from reply</p>
        )}
        {explain && item.status === "unclear" && !item.lostQuote && <p className="hint">{item.reason.text}</p>}
        {item.evidence.length > 0 ? (
          <button className="quote" onClick={onShowQuote} aria-pressed={active}>
            {item.evidence.map((e, i) => {
              const m = view.messages.find((x) => x.id === e.messageId)!;
              return (
                <span className="quote-line" key={`${e.messageId}-${e.start}`}>
                  <span className="tag">{sourceTag(m.id, view.messages)}</span>{" "}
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
