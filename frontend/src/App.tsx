import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, getHealth, reviewChat, type ReviewRequest, type ReviewResponse } from "./api/client";
import { emptyEdits, type Draft, type Edits } from "./api/draft";
import { Counts } from "./components/Counts";
import { Landing } from "./components/Landing";
import { Setup } from "./components/Setup";
import { TopBar } from "./components/TopBar";
import { Workspace, type Tab } from "./components/Workspace";
import { SAMPLE, savedAnswer } from "./lib/samples";
import { loadDraft, saveDraft } from "./lib/storage";
import { useTheme } from "./lib/theme";
import { applyEdits, isSameChat, type Status, type View } from "./lib/view";

export interface Toast {
  text: string;
  undo?: () => void;
}

type Screen = "landing" | "setup" | "review";
const screenInUrl = (): Screen => (location.hash === "#review" ? "review" : location.hash === "#setup" ? "setup" : "landing");
const urlOf = (screen: Screen) => (screen === "landing" ? location.pathname : `#${screen}`);

/** How long the sample waits for the server before it opens the saved answer. */
const SAMPLE_WAIT_MS = 2500;
const SAVED_NOTE = "The server did not answer, so this is the saved result for the sample.";

/** The server's answer, or null when it is slow or cannot be reached. */
const quickly = (request: ReviewRequest) =>
  Promise.race([reviewChat(request).catch(() => null), new Promise<null>((resolve) => window.setTimeout(resolve, SAMPLE_WAIT_MS, null))]);

const blank = (): Draft => ({ version: 1, request: { text: "", useAi: false }, review: null, edits: emptyEdits() });

export function App() {
  const [draft, setDraft] = useState<Draft>(() => loadDraft() ?? blank());
  const [screen, setScreen] = useState<Screen>(() => (draft.review && !location.hash ? "review" : screenInUrl()));
  const [tab, setTab] = useState<Tab>("brief");
  const [aiAvailable, setAiAvailable] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [before, setBefore] = useState<View | null>(null); // the brief as it was before the newest reply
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
    const sameChat = !draft.review || isSameChat(draft.review.messages, asked.text);
    const request = sameChat ? asked : { ...asked, replies: undefined };
    const saved = savedAnswer(request);
    const fresh = await (saved ? quickly(request) : reviewChat(request));
    const result = fresh ?? saved!;
    setBefore((request.replies?.length ?? 0) > (draft.request.replies?.length ?? 0) ? view : null);
    setDraft((d) => ({ ...d, request, review: result, edits: sameChat ? d.edits : emptyEdits() }));
    setToast(null); // an old Undo must not replace this new brief
    if (!fresh) notify({ text: SAVED_NOTE });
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
    const fresh = await quickly(request);
    setBefore(null);
    setDraft({ version: 1, request, review: fresh ?? SAMPLE.review, edits: emptyEdits() });
    setTab("brief");
    go("review");
    const replaced = old.request.text && old.request.text !== request.text;
    const text = [fresh ? "" : SAVED_NOTE, replaced ? "The sample replaced your earlier chat." : ""].filter(Boolean).join(" ");
    if (text) notify({ text, undo: replaced ? undoTo(old, old.review ? "review" : "setup") : undefined });
    setOpening(false);
  }

  function startOver(text: string) {
    const old = draft;
    setDraft(blank());
    setBefore(null);
    go("setup");
    notify({ text, undo: undoTo(old, shown) });
  }

  /** From a count to the first point it counts. */
  function toStatus(status: Status) {
    const first = view?.decisions.flatMap((d) => view.items.filter((i) => i.decision === d.key)).concat(view.items.filter((i) => i.decision === null)).find((i) => i.status === status);
    if (!first) return;
    setTab("brief");
    requestAnimationFrame(() => {
      const row = document.getElementById(`row-${first.id}`);
      row?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      row?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    });
  }

  return (
    <>
      <TopBar theme={theme} onTheme={toggle} onHome={() => go("landing")}>
        {shown === "review" && view && (
          <div className="wide-only">
            <Counts items={view.items} before={before} onJump={toStatus} />
          </div>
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
          before={before}
          tab={tab}
          setTab={setTab}
          setEdits={setEdits}
          notify={notify}
          onReview={review}
          onEditChat={() => go("setup")}
          onStartOver={() => startOver("Brief cleared.")}
          onJump={toStatus}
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
