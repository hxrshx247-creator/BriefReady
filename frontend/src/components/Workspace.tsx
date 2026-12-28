import { useEffect, useMemo, useRef, useState } from "react";
import type { ReviewRequest, ReviewResponse } from "../api/client";
import type { Edits } from "../api/draft";
import type { Toast } from "../App";
import type { Language } from "../lib/briefText";
import type { View } from "../lib/view";
import { Brief } from "./Brief";
import { Chat } from "./Chat";
import { Checklist } from "./Checklist";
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
  settledBefore: number | null;
  tab: Tab;
  setTab: (tab: Tab) => void;
  setEdits: SetEdits;
  notify: (toast: Toast) => void;
  onReview: (request: ReviewRequest) => Promise<ReviewResponse>;
  onEditChat: () => void;
  onStartOver: () => void;
}

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const beside = () => matchMedia("(min-width: 1024px)").matches;
const rowId = (itemId: string) => `row-${itemId}`;

export function Workspace({ request, review, view, edits, settledBefore, tab, setTab, setEdits, notify, onReview, onEditChat, onStartOver }: Props) {
  const [active, setActive] = useState<Active | null>(null);
  const [language, setLanguage] = useState<Language>("hinglish");
  const heading = useRef<HTMLHeadingElement>(null);
  const client = useMemo(() => review.messages.find((m) => m.role === "client" && m.speaker)?.speaker ?? null, [review]);

  useEffect(() => {
    setActive(null);
    setTab("brief");
    heading.current?.focus({ preventScroll: true });
  }, [review, setTab]);

  const toRow = (id: string, focus: boolean) =>
    requestAnimationFrame(() => {
      const row = document.getElementById(rowId(id));
      row?.scrollIntoView({ block: beside() ? "nearest" : "center", behavior: beside() && !calm() ? "smooth" : "auto" });
      if (focus) row?.querySelector<HTMLElement>(".quote")?.focus({ preventScroll: true });
    });

  function fromBrief(id: string) {
    if (active?.id === id && beside()) return setActive(null);
    setActive({ id, from: "brief" });
    if (!beside()) setTab("chat");
  }

  function fromChat(id: string) {
    setActive({ id, from: "chat" });
    if (!beside()) setTab("brief");
    toRow(id, !beside());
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

      <div className="split">
        <Chat
          request={request}
          view={view}
          active={active}
          onPick={fromChat}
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
          settledBefore={settledBefore}
          replies={request.replies?.length ?? 0}
          active={active?.id ?? null}
          rowId={rowId}
          onShowQuote={fromBrief}
          language={language}
          notify={notify}
        />
      </div>

      <div className="after">
        <Questions review={review} view={view} edits={edits} setEdits={setEdits} language={language} setLanguage={setLanguage} client={client} notify={notify} />
        <Checklist review={review} edits={edits} setEdits={setEdits} notify={notify} />
      </div>
    </main>
  );
}
