import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, parseChat, type ParseResponse, type ReviewRequest, type ReviewResponse } from "../api/client";
import { errorText } from "../App";
import { SAMPLES } from "../lib/samples";

interface Props {
  request: ReviewRequest;
  aiAvailable: boolean;
  onChange: (request: ReviewRequest) => void;
  onReview: (request: ReviewRequest) => Promise<ReviewResponse>;
  onBack?: () => void;
}

const MAX_TEXT = 20_000;

export function Paste({ request, aiAvailable, onChange, onReview, onBack }: Props) {
  const [parsed, setParsed] = useState<{ text: string; result: ParseResponse } | null>(null);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<{ text: string; about: "text" | "client" } | null>(null);
  const picker = useRef<HTMLFieldSetElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(request.text);
  latest.current = request.text;

  const { text } = request;
  const speakers = parsed?.text === text ? parsed.result.speakers : [];
  const needsChoice = speakers.length > 1;
  const chosen = speakers.some((s) => s.name === request.clientSpeaker) ? request.clientSpeaker : null;

  useEffect(() => {
    if (!text.trim() || text.length > MAX_TEXT) return;
    const timer = window.setTimeout(() => {
      // A failure here is silent: pressing Review shows it.
      parseChat({ text, replies: request.replies }).then(
        (result) => latest.current === text && setParsed({ text, result }),
        () => {},
      );
    }, 350);
    return () => window.clearTimeout(timer);
  }, [text, request.replies]);

  function change(next: string) {
    setError(null);
    onChange({ ...request, text: next, clientSpeaker: null });
  }

  function askForClient() {
    setError({ text: "Choose which person is the client.", about: "client" });
    requestAnimationFrame(() => picker.current?.querySelector("input")?.focus());
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!text.trim() || text.length > MAX_TEXT) {
      setError({ text: text.trim() ? "This chat is too long. Paste up to 20,000 characters." : "Paste a request or chat first.", about: "text" });
      box.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    const timer = window.setTimeout(() => setSlow(true), 4000);
    try {
      let result = parsed?.text === text ? parsed.result : null;
      if (!result) {
        result = await parseChat({ text, replies: request.replies });
        setParsed({ text, result });
      }
      const names = result.speakers.map((s) => s.name);
      const client = names.length === 1 ? names[0] : names.includes(request.clientSpeaker ?? "") ? request.clientSpeaker : null;
      if (names.length > 1 && !client) askForClient();
      else await onReview({ ...request, clientSpeaker: client });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      if (code === "client_required" || code === "unknown_client") askForClient();
      else setError({ text: errorText(e), about: "text" });
    } finally {
      window.clearTimeout(timer);
      setSlow(false);
      setBusy(false);
    }
  }

  return (
    <div className="paste-page">
      <header className="paste-head">
        <p className="brand">BriefReady</p>
        {onBack && (
          <button className="button quiet on-dark" onClick={onBack}>
            Back to the brief
          </button>
        )}
      </header>
      <main className="paste-main">
        <h1>
          See what your client <em>really agreed to</em>
        </h1>
        <p className="lead">Paste a website request or WhatsApp chat, in English or Hinglish. You get an editable brief and the questions to ask before you quote a price.</p>

        <form className="paste-card" onSubmit={submit} noValidate>
          <label htmlFor="chat">Client request or chat</label>
          <textarea
            id="chat"
            ref={box}
            value={text}
            rows={9}
            placeholder={"Client: Website chahiye, 3 pages\nMe: Kab tak?\nClient: Jaldi"}
            onChange={(e) => change(e.target.value)}
            aria-invalid={error?.about === "text"}
            aria-describedby={error?.about === "text" ? "paste-error" : undefined}
          />
          {error?.about === "text" && (
            <p className="error" id="paste-error" role="alert">
              {error.text}
            </p>
          )}

          {!text && (
            <div className="samples">
              <span>Or try a sample:</span>
              {SAMPLES.map((s) => (
                <button type="button" className="sample" key={s.name} onClick={() => change(s.text)}>
                  <strong>{s.name}</strong> {s.note}
                </button>
              ))}
            </div>
          )}

          {needsChoice && (
            <fieldset className="picker" ref={picker}>
              <legend>Who is the client?</legend>
              <div className="choices">
                {speakers.map((s) => (
                  <label key={s.name} className="choice">
                    <input
                      type="radio"
                      name="client"
                      checked={chosen === s.name}
                      onChange={() => {
                        setError(null);
                        onChange({ ...request, clientSpeaker: s.name });
                      }}
                    />
                    <span>
                      {s.name} <small>{s.messageCount === 1 ? "1 message" : `${s.messageCount} messages`}</small>
                    </span>
                  </label>
                ))}
              </div>
              {error?.about === "client" && (
                <p className="error" role="alert">
                  {error.text}
                </p>
              )}
            </fieldset>
          )}

          {aiAvailable && (
            <label className="ai">
              <input type="checkbox" checked={request.useAi ?? false} onChange={(e) => onChange({ ...request, useAi: e.target.checked })} />
              <span>Also use Google Gemini to find points. Google may use this text to improve its products.</span>
            </label>
          )}

          <div className="paste-actions">
            <button className="button primary" type="submit" aria-disabled={busy}>
              {busy ? "Reviewing…" : "Review this chat"}
            </button>
            <p className="hint">{slow ? "The server is waking up. This can take a minute." : "Your chat is not stored on our server."}</p>
          </div>
        </form>
      </main>
    </div>
  );
}
