import { useState } from "react";
import type { ReviewResponse } from "../api/client";
import type { Edits } from "../api/draft";
import { questionsText, type Language } from "../lib/briefText";
import { Editable } from "./Editable";
import type { SetEdits } from "./Result";

interface Props {
  review: ReviewResponse;
  edits: Edits;
  setEdits: SetEdits;
  language: Language;
  setLanguage: (l: Language) => void;
  copy: (text: string, what: string) => void;
}

export function Questions({ review, edits, setEdits, language, setLanguage, copy }: Props) {
  const [editing, setEditing] = useState<string | null>(null);

  if (!review.questions.length)
    return (
      <section aria-labelledby="questions-title">
        <h2 id="questions-title">Questions for the client</h2>
        <p className="empty">Nothing left to ask. Send the brief to the client for a final yes before you start.</p>
      </section>
    );

  return (
    <section className="questions" aria-labelledby="questions-title">
      <div className="section-head">
        <h2 id="questions-title">Questions for the client</h2>
        <button className="button primary" onClick={() => copy(questionsText(review, edits, language), "Questions")}>
          Copy questions
        </button>
      </div>
      <div className="switch" role="group" aria-label="Language of the questions">
        {(["hinglish", "en"] as const).map((l) => (
          <button key={l} aria-pressed={language === l} onClick={() => setLanguage(l)}>
            {l === "en" ? "English" : "Hinglish"}
          </button>
        ))}
      </div>
      <ol>
        {review.questions.map((q, i) => {
          const text = edits.questions[q.id]?.[language] ?? q.text[language];
          return (
            <li key={q.id}>
              {editing === q.id ? (
                <Editable
                  key={language}
                  label={`Question ${i + 1}`}
                  start={text}
                  onCancel={() => setEditing(null)}
                  onSave={(v) => {
                    setEdits((e) => ({ ...e, questions: { ...e.questions, [q.id]: { ...e.questions[q.id], [language]: v } } }));
                    setEditing(null);
                  }}
                />
              ) : (
                <>
                  <p>{text}</p>
                  <button className="button quiet small" aria-label={`Edit question ${i + 1}`} onClick={() => setEditing(q.id)}>
                    Edit
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
