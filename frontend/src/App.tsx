import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, getHealth, reviewChat, type ReviewRequest, type ReviewResponse } from "./api/client";
import { emptyEdits, type Draft, type Edits } from "./api/draft";
import { DecisionMap } from "./components/DecisionMap";
import { Landing } from "./components/Landing";
import { Setup } from "./components/Setup";
import { TopBar } from "./components/TopBar";
import { Workspace, type Tab } from "./components/Workspace";
import { readinessText } from "./lib/briefText";
import { SAMPLE } from "./lib/samples";
import { loadDraft, saveDraft } from "./lib/storage";
import { useTheme } from "./lib/theme";
import { applyEdits } from "./lib/view";

export interface Toast {
  text: string;
  undo?: () => void;
}

type Screen = "landing" | "setup" | "review";
const screenInUrl = (): Screen => (location.hash === "#review" ? "review" : location.hash === "#setup" ? "setup" : "landing");
const urlOf = (screen: Screen) => (screen === "landing" ? location.pathname : `#${screen}`);

/** How long the sample waits for the server before it opens the saved answer. */
const SAMPLE_WAIT_MS = 2500;

const blank = (): Draft => ({ version: 1, request: { text: "", useAi: false }, review: null, edits: emptyEdits() });

export function App() {
  const [draft, setDraft] = useState<Draft>(() => loadDraft() ?? blank());
  const [screen, setScreen] = useState<Screen>(() => (draft.review && !location.hash ? "review" : screenInUrl()));
  const [tab, setTab] = useState<Tab>("brief");
  const [aiAvailable, setAiAvailable] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [settledBefore, setSettledBefore] = useState<number | null>(null);
  const [opening, setOpening] = useState(false);
  const timer = useRef(0);
  const { theme, toggle } = useTheme();

  const view = useMemo(() => (draft.review ? applyEdits(draft.review, draft.edits) : null), [draft.review, draft.edits]);
  const shown: Screen = screen === "review" && !view ? "landing" : screen;

  useEffect(() => {
    getHealth().then((h) => setAiAvailable(h.aiAvailable), () => {});
    const back = () => setScreen(screenInUrl());
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);

  useEffect(() => {
    if (screenInUrl() !== shown) history.replaceState(null, "", urlOf(shown));
  }, [shown]);

  useEffect(() => saveDraft(draft.request.text || draft.review ? draft : null), [draft]);

  const go = useCallback((next: Screen) => {
    if (screenInUrl() !== next) history.pushState(null, "", urlOf(next));
    setScreen(next);
    window.scrollTo({ top: 0 });
  }, []);

  const notify = useCallback((next: Toast) => {
    window.clearTimeout(timer.current);
    setToast(next);
    timer.current = window.setTimeout(() => setToast(null), next.undo ? 9000 : 4000);
  }, []);

  const setEdits = useCallback((change: (e: Edits) => Edits) => setDraft((d) => ({ ...d, edits: change(d.edits) })), []);

  async function review(asked: ReviewRequest): Promise<ReviewResponse> {
    // Edits and replies belong to one chat. Another chat pasted over it starts clean.
    const sameChat = !draft.review || draft.review.messages.some((m) => asked.text.includes(m.text));
    const request = sameChat ? asked : { ...asked, replies: undefined };
    const result = await reviewChat(request);
    setSettledBefore(request.replies?.length && view ? view.readiness.settled : null);
    setDraft((d) => ({ ...d, request, review: result, edits: sameChat ? d.edits : emptyEdits() }));
    setToast(null); // an old Undo must not replace this new brief
    go("review");
    return result;
  }

  function undoTo(old: Draft, to: Screen) {
    return () => {
      setDraft(old);
      setToast(null);
      go(to);
    };
  }

  async function trySample() {
    if (opening) return;
    const old = draft;
    const { request } = SAMPLE;
    setOpening(true);
    const late = new Promise<null>((resolve) => window.setTimeout(resolve, SAMPLE_WAIT_MS, null));
    const fresh = await Promise.race([reviewChat(request).catch(() => null), late]);
    setSettledBefore(null);
    setDraft({ version: 1, request, review: fresh ?? SAMPLE.review, edits: emptyEdits() });
    setTab("brief");
    go("review");
    const replaced = old.request.text && old.request.text !== request.text;
    const text = [fresh ? "" : "The server did not answer, so this is the saved result for the sample.", replaced ? "The sample replaced your earlier chat." : ""].filter(Boolean).join(" ");
    if (text) notify({ text, undo: replaced ? undoTo(old, old.review ? "review" : "setup") : undefined });
    setOpening(false);
  }

  function startOver(text: string) {
    const old = draft;
    setDraft(blank());
    setSettledBefore(null);
    go("setup");
    notify({ text, undo: undoTo(old, shown) });
  }

  function toDecision(key: string) {
    setTab("brief");
    requestAnimationFrame(() => {
      const heading = document.getElementById(`decision-${key}`);
      heading?.closest("section")?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      heading?.focus({ preventScroll: true });
    });
  }

  function toQuestions() {
    setTab("questions");
    requestAnimationFrame(() => {
      const heading = document.getElementById("questions-title");
      const phone = matchMedia("(max-width: 767px)").matches;
      if (phone) window.scrollTo({ top: 0 });
      else heading?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      heading?.focus({ preventScroll: true });
    });
  }

  const questions = draft.review?.questions.length ?? 0;

  return (
    <>
      <TopBar theme={theme} onTheme={toggle} onHome={() => go("landing")}>
        {shown === "review" && view && (
          <>
            <p className="count" role="status">
              <span className="fade" key={readinessText(view.readiness)}>
                <span className="count-lead">{view.readiness.status === "ready_to_quote" ? "Ready to quote: " : "Ask first: "}</span>
                {view.readiness.settled} of {view.readiness.total} settled
              </span>
            </p>
            <div className="wide-only">
              <DecisionMap view={view} onJump={toDecision} />
            </div>
            {questions > 0 && (
              <button className="link to-questions" onClick={toQuestions}>
                {questions} {questions === 1 ? "question" : "questions"}
              </button>
            )}
          </>
        )}
      </TopBar>

      {shown === "landing" && <Landing busy={opening} onStart={() => go("setup")} onSample={trySample} />}
      {shown === "setup" && (
        <Setup
          request={draft.request}
          aiAvailable={aiAvailable}
          onChange={(request) => setDraft((d) => ({ ...d, request }))}
          onReview={review}
          onClear={() => startOver("Chat cleared.")}
          onBack={draft.review ? () => go("review") : undefined}
        />
      )}
      {shown === "review" && draft.review && view && (
        <Workspace
          request={draft.request}
          review={draft.review}
          view={view}
          edits={draft.edits}
          settledBefore={settledBefore}
          tab={tab}
          setTab={setTab}
          setEdits={setEdits}
          notify={notify}
          onReview={review}
          onEditChat={() => go("setup")}
          onStartOver={() => startOver("Brief cleared.")}
          onJump={toDecision}
        />
      )}

      <div className="toast-area" role="status">
        {toast && (
          <div className="toast">
            {toast.text}
            {toast.undo && <button onClick={toast.undo}>Undo</button>}
          </div>
        )}
      </div>
    </>
  );
}

export const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : "Something went wrong. Your text is safe in this browser. Try again.";
