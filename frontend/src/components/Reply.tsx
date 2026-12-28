import { useRef, useState, type FormEvent } from "react";
import type { ReviewRequest, ReviewResponse } from "../api/client";
import { errorText } from "../App";
import { SAMPLE } from "../lib/samples";

interface Props {
  request: ReviewRequest;
  open: boolean;
  setOpen: (open: boolean) => void;
  onReview: (request: ReviewRequest) => Promise<ReviewResponse>;
}

export function Reply({ request, open, setOpen, onReview }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const opener = useRef<HTMLButtonElement>(null);
  const replies = request.replies ?? [];
  const sample = request.text === SAMPLE.request.text && !replies.length && text !== SAMPLE.reply;

  async function run(next: string[]) {
    setBusy(true);
    setError("");
    try {
      await onReview({ ...request, replies: next });
      setText("");
      setOpen(false);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!text.trim()) return setError("Paste the client’s reply first.");
    if (text.length > 5000) return setError("This reply is too long. Paste up to 5,000 characters.");
    if (replies.length >= 10) return setError("You have added 10 replies. Use Edit chat to paste the full chat again.");
    void run([...replies, text]);
  }

  function close() {
    setOpen(false);
    setError("");
    requestAnimationFrame(() => opener.current?.focus());
  }

  if (!open)
    return (
      <div className="reply">
        <div className="row">
          <button ref={opener} className="button outline" onClick={() => setOpen(true)}>
            Add client reply
          </button>
          {replies.length > 0 && (
            <button className="button plain" aria-disabled={busy} onClick={() => !busy && void run(replies.slice(0, -1))}>
              Remove last reply
            </button>
          )}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    );

  return (
    <form className="reply reply-open" onSubmit={submit} noValidate>
      <label htmlFor="reply">Client’s reply</label>
      <textarea id="reply" rows={4} autoFocus value={text} placeholder={"1. 20 January tak live\n2. abhi nahi"} onChange={(e) => setText(e.target.value)} aria-invalid={!!error} aria-describedby="reply-help" onKeyDown={(e) => e.key === "Escape" && close()} />
      <p className={error ? "error" : "hint"} id="reply-help" role={error ? "alert" : undefined}>
        {error || "Numbered answers are matched to your questions."}
      </p>
      <div className="row">
        <button className="button primary" aria-disabled={busy}>
          {busy ? "Reviewing…" : "Review reply"}
        </button>
        <button type="button" className="button plain" onClick={close}>
          Cancel
        </button>
        {sample && (
          <button type="button" className="button outline" onClick={() => setText(SAMPLE.reply)}>
            Use a sample answer
          </button>
        )}
      </div>
    </form>
  );
}
