import { useEffect, useMemo, useRef, useState } from "react";
import type { ReviewRequest, ReviewResponse } from "../api/client";
import type { Edits } from "../api/draft";
import type { Toast } from "../App";
import type { Language } from "../lib/briefText";
import { updatedByReply, type Status, type View } from "../lib/view";
import { Brief } from "./Brief";
import { Chat } from "./Chat";
import { Connector } from "./Connector";
import { Counts } from "./Counts";
import { Checklist } from "./Checklist";
import { PrintBrief } from "./PrintBrief";
import { Questions } from "./Questions";

export type SetEdits = (change: (e: Edits) => Edits) => void;
export type Tab = "chat" | "brief" | "questions";

/** The selected point, and which side it was picked on: the other side scrolls to it. */
export interface Active {
  id: string;
  from: "brief" | "chat";
}

interface Props {
  request: ReviewRequest;
  review: ReviewResponse;
  view: View;
  edits: Edits;
  before: View | null;
  tab: Tab;
  setTab: (tab: Tab) => void;
  setEdits: SetEdits;
  notify: (toast: Toast) => void;
  onReview: (request: ReviewRequest) => Promise<ReviewResponse>;
  onEditChat: () => void;
  onStartOver: () => void;
  onJump: (status: Status) => void;
}

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const beside = () => matchMedia("(min-width: 1024px)").matches;
const rowId = (itemId: string) => `row-${itemId}`;

export function Workspace({ request, review, view, edits, before, tab, setTab, setEdits, notify, onReview, onEditChat, onStartOver, onJump }: Props) {
  const [active, setActive] = useState<Active | null>(null);
  const [language, setLanguage] = useState<Language>("hinglish");
  const [replying, setReplying] = useState(false);
  const split = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const client = useMemo(() => review.messages.find((m) => m.role === "client" && m.speaker)?.speaker ?? null, [review]);

  useEffect(() => {
    // Beside the chat, open with one link drawn: what the reply changed, or else the first open point.
    const quoted = review.items.filter((i) => i.decision && i.evidence.length);
    const replies = request.replies?.length ?? 0;
    const first = quoted.find((i) => updatedByReply(i, replies)) ?? quoted.find((i) => i.status === "unclear");
    setActive(first && beside() ? { id: first.id, from: "brief" } : null);
    setReplying(false);
    setTab("brief");
    heading.current?.focus({ preventScroll: true });
    // Only a new review starts over, never an edit or a tab change.
  }, [review]);

  const toRow = (id: string, focus: boolean) =>
    requestAnimationFrame(() => {
      const row = document.getElementById(rowId(id));
      row?.scrollIntoView({ block: beside() ? "nearest" : "center", behavior: beside() && !calm() ? "smooth" : "auto" });
      if (focus) row?.querySelector<HTMLElement>(".quote")?.focus({ preventScroll: true });
    });

  function fromBrief(id: string) {
    setActive({ id, from: "brief" });
    if (!beside()) setTab("chat");
  }

  /** From the top of the brief: the row and its quotes together, or the chat on a phone. */
  function showRow(id: string) {
    fromBrief(id);
    if (beside()) toRow(id, false);
  }

  /** To a message that could not be read, which has no row in the brief. */
  function showMessage(id: string) {
    setActive(null);
    if (!beside()) setTab("chat");
    requestAnimationFrame(() => {
      const message = document.getElementById(`message-${id}`);
      message?.scrollIntoView({ block: "center", behavior: beside() && !calm() ? "smooth" : "auto" });
      message?.focus({ preventScroll: true });
    });
  }

  function fromChat(id: string) {
    setActive({ id, from: "chat" });
    if (!beside()) setTab("brief");
    toRow(id, !beside());
  }

  function reply() {
    setTab("chat");
    setReplying(true);
    window.scrollTo({ top: beside() ? 0 : document.body.scrollHeight });
  }

  const selected = view.items.find((i) => i.id === active?.id);

  return (
    <main className="workspace" data-tab={tab}>
      <nav className="tabs" aria-label="Parts of the review">
        {(["chat", "brief", "questions"] as const).map((t) => (
          <button
            key={t}
            className={`tab-${t}`}
            aria-pressed={tab === t}
            onClick={() => {
              setTab(t);
              window.scrollTo({ top: 0 });
            }}
          >
            {t === "chat" ? "Chat" : t === "brief" ? "Brief" : "Questions"}
          </button>
        ))}
      </nav>
      <p className="sr-only" role="status">
        {selected && `Showing the words behind ${selected.label}`}
      </p>

      <div className="phone-only">
        <Counts items={view.items} before={before} onJump={onJump} />
      </div>

      <div className="split" ref={split}>
        <Chat
          request={request}
          view={view}
          active={active}
          onPick={fromChat}
          replying={replying}
          setReplying={setReplying}
          onReview={onReview}
          onEdit={onEditChat}
          onStartOver={onStartOver}
          onBack={() => {
            setTab("brief");
            if (active) toRow(active.id, true);
          }}
        />
        <Brief
          heading={heading}
          client={client}
          review={review}
          view={view}
          edits={edits}
          setEdits={setEdits}
          before={before}
          replies={request.replies?.length ?? 0}
          active={active?.id ?? null}
          rowId={rowId}
          onShowQuote={fromBrief}
          onShowRow={showRow}
          onShowMessage={showMessage}
          onPdf={() => window.print()}
          language={language}
          notify={notify}
        />
        <Connector split={split} activeId={active?.id ?? null} version={view} />
      </div>

      <div className="after">
        <Questions review={review} view={view} edits={edits} setEdits={setEdits} language={language} setLanguage={setLanguage} client={client} notify={notify} onReply={reply} />
        <Checklist review={review} edits={edits} setEdits={setEdits} notify={notify} />
      </div>
      <PrintBrief client={client} review={review} view={view} edits={edits} />
    </main>
  );
}
