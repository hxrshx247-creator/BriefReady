import { useEffect, useRef, useState } from "react";
import type { ReviewRequest, ReviewResponse } from "../api/client";
import type { Edits } from "../api/draft";
import type { Toast } from "../App";
import { briefText, questionsText, readinessText, type Language } from "../lib/briefText";
import { copyText } from "../lib/storage";
import { Brief } from "./Brief";
import { Chat } from "./Chat";
import { Checklist } from "./Checklist";
import { Questions } from "./Questions";
import { Reply } from "./Reply";

export type SetEdits = (change: (e: Edits) => Edits) => void;

interface Props {
  request: ReviewRequest;
  review: ReviewResponse;
  edits: Edits;
  settledBefore: number | null;
  setEdits: SetEdits;
  notify: (toast: Toast) => void;
  onReview: (request: ReviewRequest) => Promise<ReviewResponse>;
  onEditChat: () => void;
  onStartOver: () => void;
}

export function Result({ request, review, edits, settledBefore, setEdits, notify, onReview, onEditChat, onStartOver }: Props) {
  const [active, setActive] = useState<string | null>(null);
  const [tab, setTab] = useState<"brief" | "chat">("brief");
  const [language, setLanguage] = useState<Language>("hinglish");
  const heading = useRef<HTMLHeadingElement>(null);
  const { readiness, decisions } = review;
  const ready = readiness.status === "ready_to_quote";

  useEffect(() => {
    setActive(null);
    heading.current?.focus({ preventScroll: true });
  }, [review]);

  async function copy(text: string, what: string) {
    notify({ text: (await copyText(text)) ? `${what} copied.` : "Copying was blocked. Select the text and copy it yourself." });
  }

  function showQuote(itemId: string) {
    setActive(itemId);
    setTab("chat");
  }

  return (
    <div className="result">
      <header className="bar">
        <p className="brand">BriefReady</p>
        <p className={`pill ${ready ? "confirmed" : "unclear"}`}>{readinessText(readiness)}</p>
        <div className="bar-actions">
          <button className="button quiet" onClick={onStartOver}>
            New chat
          </button>
          <button className="button primary" onClick={() => copy(briefText(review, edits, language), "Brief")}>
            Copy brief
          </button>
        </div>
      </header>

      <div className="tabs" role="group" aria-label="Show">
        <button aria-pressed={tab === "brief"} onClick={() => setTab("brief")}>
          Brief
        </button>
        <button aria-pressed={tab === "chat"} onClick={() => setTab("chat")}>
          Original chat
        </button>
      </div>

      <div className="columns" data-tab={tab}>
        <Chat review={review} active={active} onEdit={onEditChat} onBack={() => setTab("brief")} />

        <main className="work">
          <section className="verdict" data-ready={ready}>
            <h1 ref={heading} tabIndex={-1}>
              {ready ? "Ready to quote" : "Ask first, then quote"}
            </h1>
            <p>
              {settledBefore !== null && settledBefore !== readiness.settled ? (
                <>
                  The reply moved this from {settledBefore} of 6 to <strong>{readiness.settled} of 6</strong> decisions settled.
                </>
              ) : (
                <>
                  <strong>
                    {readiness.settled} of {readiness.total}
                  </strong>{" "}
                  decisions that affect the price are settled.
                </>
              )}
            </p>
            <ul className="decisions">
              {decisions.map((d) => (
                <li key={d.key} data-settled={d.settled}>
                  {d.label}
                  <span>{d.settled ? "Settled" : "Open"}</span>
                </li>
              ))}
            </ul>
            {review.questions.length > 0 && (
              <button className="button yellow" onClick={() => copy(questionsText(review, edits, language), "Questions")}>
                {review.questions.length === 1 ? "Copy the question to ask" : `Copy the ${review.questions.length} questions to ask`}
              </button>
            )}
            {review.ai === "failed" && <p className="hint">The AI model could not be reached, so this brief uses our own rules only.</p>}
          </section>

          <Brief review={review} edits={edits} setEdits={setEdits} active={active} onShowQuote={showQuote} />
          <Questions review={review} edits={edits} setEdits={setEdits} language={language} setLanguage={setLanguage} copy={copy} />
          <Reply request={request} onReview={onReview} />
          <Checklist review={review} edits={edits} setEdits={setEdits} copy={copy} />
        </main>
      </div>
    </div>
  );
}
