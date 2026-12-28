import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, getHealth, reviewChat, type ReviewRequest, type ReviewResponse } from "./api/client";
import { emptyEdits, type Draft, type Edits } from "./api/draft";
import { Paste } from "./components/Paste";
import { Result } from "./components/Result";
import { loadDraft, saveDraft } from "./lib/storage";

export interface Toast {
  text: string;
  undo?: () => void;
}

const blank = (): Draft => ({ version: 1, request: { text: "", useAi: false }, review: null, edits: emptyEdits() });

export function App() {
  const [draft, setDraft] = useState<Draft>(() => loadDraft() ?? blank());
  const [pasting, setPasting] = useState(() => !loadDraft()?.review);
  const [aiAvailable, setAiAvailable] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [settledBefore, setSettledBefore] = useState<number | null>(null);
  const timer = useRef(0);

  useEffect(() => {
    // Also wakes a sleeping server before the user needs it.
    getHealth().then((h) => setAiAvailable(h.aiAvailable), () => {});
  }, []);

  useEffect(() => saveDraft(draft.request.text || draft.review ? draft : null), [draft]);

  const notify = useCallback((next: Toast) => {
    window.clearTimeout(timer.current);
    setToast(next);
    timer.current = window.setTimeout(() => setToast(null), next.undo ? 9000 : 2600);
  }, []);

  const setEdits = useCallback((change: (e: Edits) => Edits) => setDraft((d) => ({ ...d, edits: change(d.edits) })), []);

  async function review(request: ReviewRequest): Promise<ReviewResponse> {
    const result = await reviewChat(request);
    setSettledBefore(request.replies?.length && draft.review ? draft.review.readiness.settled : null);
    setDraft((d) => ({ ...d, request, review: result }));
    setPasting(false);
    setToast(null); // an old Undo must not replace this new brief
    window.scrollTo({ top: 0 });
    return result;
  }

  function startOver() {
    const old = draft;
    setDraft(blank());
    setPasting(true);
    setSettledBefore(null);
    notify({
      text: "Brief cleared.",
      undo: () => {
        setDraft(old);
        setPasting(!old.review);
        setToast(null);
      },
    });
  }

  return (
    <>
      {pasting || !draft.review ? (
        <Paste
          request={draft.request}
          aiAvailable={aiAvailable}
          onChange={(request) => setDraft((d) => ({ ...d, request }))}
          onReview={review}
          onBack={draft.review ? () => setPasting(false) : undefined}
        />
      ) : (
        <Result
          request={draft.request}
          review={draft.review}
          edits={draft.edits}
          settledBefore={settledBefore}
          setEdits={setEdits}
          notify={notify}
          onReview={review}
          onEditChat={() => setPasting(true)}
          onStartOver={startOver}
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
