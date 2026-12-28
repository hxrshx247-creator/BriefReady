import { useState, type FormEvent } from "react";
import type { ReviewRequest, ReviewResponse } from "../api/client";
import { errorText } from "../App";

interface Props {
  request: ReviewRequest;
  onReview: (request: ReviewRequest) => Promise<ReviewResponse>;
}

export function Reply({ request, onReview }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const replies = request.replies ?? [];

  async function run(next: string[], clear: boolean) {
    setBusy(true);
    setError("");
    try {
      await onReview({ ...request, replies: next });
      if (clear) setText("");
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
    void run([...replies, text], true);
  }

  return (
    <section className="reply" aria-labelledby="reply-title">
      <h2 id="reply-title">Got a reply?</h2>
      <form onSubmit={submit} noValidate>
        <label htmlFor="reply">Paste the client’s answer. Numbered answers like “1. 25 January” are matched to the questions above.</label>
        <textarea id="reply" rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={!!error} aria-describedby={error ? "reply-error" : undefined} />
        {error && (
          <p className="error" id="reply-error" role="alert">
            {error}
          </p>
        )}
        <div className="row">
          <button className="button dark" aria-disabled={busy}>
            {busy ? "Reviewing…" : "Add reply and review again"}
          </button>
          {replies.length > 0 && (
            <button type="button" className="button quiet" disabled={busy} onClick={() => void run(replies.slice(0, -1), false)}>
              Remove last reply
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
