import { useState } from "react";
import type { Question, ReviewResponse } from "../api/client";
import type { Edits } from "../api/draft";
import type { Toast } from "../App";
import { briefText, questionsText, type Language } from "../lib/briefText";
import { groupStatus, type View } from "../lib/view";
import { CopyButton } from "./CopyButton";
import { Editable } from "./Editable";
import { Pencil, Tick } from "./icons";
import type { SetEdits } from "./Workspace";

interface Props {
  review: ReviewResponse;
  view: View;
  edits: Edits;
  setEdits: SetEdits;
  language: Language;
  setLanguage: (l: Language) => void;
  client: string | null;
  notify: (toast: Toast) => void;
  onReply: () => void;
}

export function Questions({ review, view, edits, setEdits, language, setLanguage, client, notify, onReply }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const { questions } = review;
  const items = new Map(view.items.map((i) => [i.id, i]));
  const numbered = questions.map((q, i) => ({ q, number: i + 1, blocks: q.itemIds.some((id) => items.get(id)?.decision) }));
  const count = questions.length;
  const edited = view.items.filter((i) => i.lostQuote).length;

  const row = ({ q, number }: { q: Question; number: number }) => {
    const text = edits.questions[q.id]?.[language] ?? q.text[language];
    return (
      <li key={q.id}>
        <span className="question-number">{number}</span>
        {editing === q.id ? (
          <Editable
            key={language}
            label={`Question ${number}`}
            start={text}
            onCancel={() => setEditing(null)}
            onSave={(v) => {
              setEdits((e) => ({ ...e, questions: { ...e.questions, [q.id]: { ...e.questions[q.id], [language]: v } } }));
              setEditing(null);
            }}
          />
        ) : (
          <div>
            <button className="value" aria-label={`Question ${number}: ${text} Edit`} onClick={() => setEditing(q.id)}>
              <span>{text}</span>
              <Pencil />
            </button>
            <p className="settles">
              <span className="feeds" aria-hidden="true">
                {view.decisions.map((d, n) => {
                  const own = d.itemIds.filter((id) => q.itemIds.includes(id)).map((id) => items.get(id)!.status);
                  return own.length ? (
                    <span key={d.key} className={`square ${groupStatus(own.map((status) => ({ status })))}`}>
                      {n + 1}
                    </span>
                  ) : null;
                })}
              </span>
              Settles {q.itemIds.map((id) => items.get(id)?.label).join(", ")}
            </p>
          </div>
        )}
      </li>
    );
  };

  const groups = [
    { title: "Ask before quoting", about: "These change the price. Get an answer to each one before you send a quote.", rows: numbered.filter((n) => n.blocks), kind: "blockers" },
    { title: "Good to ask", about: "These shape the work, but not the price.", rows: numbered.filter((n) => !n.blocks), kind: "" },
  ].filter((g) => g.rows.length);

  return (
    <section className="questions" aria-labelledby="questions-title">
      <div className="band">
        <div className="band-inner">
          <h2 id="questions-title" tabIndex={-1}>
            {count ? `Ask ${client ?? "the client"} ${count === 1 ? "this question" : `these ${count} questions`}` : "Questions"}
          </h2>
          {count > 0 && (
            <div className="band-actions">
              <div className="switch" role="group" aria-label="Language of the questions">
                {(["hinglish", "en"] as const).map((l) => (
                  <button key={l} aria-pressed={language === l} onClick={() => setLanguage(l)}>
                    {language === l && <Tick />}
                    {l === "en" ? "English" : "Hinglish"}
                  </button>
                ))}
              </div>
              <div className="copy-questions">
                <CopyButton kind="primary" text={() => questionsText(review, edits, language)} notify={notify}>
                  Copy questions
                </CopyButton>
              </div>
            </div>
          )}
        </div>
      </div>
      {count === 0 && (
        <div className="empty">
          <p>
            {edited ? "You changed a confirmed point. Send the brief to the client and get a clear yes to it." : "Nothing left to ask. Send the brief to the client for a final yes before you start."}
          </p>
          <CopyButton kind="primary" text={() => briefText(review, edits, language)} notify={notify}>
            Copy brief
          </CopyButton>
        </div>
      )}
      {groups.map((g, i) => (
        <div className="offset" key={g.title}>
          <div>
            <h3>{g.title}</h3>
            <p className="about">{g.about}</p>
            {i === 0 && (
              <div className="next">
                <p>Copy the questions, send them on WhatsApp, then paste the answer here. The brief updates itself.</p>
                <button className="button outline" onClick={onReply}>
                  Add client reply
                </button>
              </div>
            )}
          </div>
          <ol className={g.kind}>{g.rows.map(row)}</ol>
        </div>
      ))}
      {count > 0 && (
        <div className="phone-only more-copy">
          <CopyButton text={() => briefText(review, edits, language)} notify={notify}>
            Copy brief
          </CopyButton>
        </div>
      )}
    </section>
  );
}
