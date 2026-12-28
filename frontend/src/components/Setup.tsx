import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, parseChat, type ParseResponse, type ReviewRequest, type ReviewResponse } from "../api/client";
import { errorText } from "../App";
import { SAMPLES } from "../lib/samples";
import { longDate } from "../lib/view";
import { Tick } from "./icons";

interface Props {
  request: ReviewRequest;
  aiAvailable: boolean;
  onChange: (request: ReviewRequest) => void;
  onReview: (request: ReviewRequest) => Promise<ReviewResponse>;
  onClear: () => void;
  onBack?: () => void;
}

const MAX_TEXT = 20_000;

export function Setup({ request, aiAvailable, onChange, onReview, onClear, onBack }: Props) {
  const [parsed, setParsed] = useState<{ text: string; result: ParseResponse } | null>(null);
  const [parseFailed, setParseFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(request.text);
  latest.current = request.text;

  const { text } = request;
  const result = parsed?.text === text ? parsed.result : null;
  const speakers = result?.speakers ?? [];
  const client = speakers.length === 1 ? speakers[0].name : speakers.some((s) => s.name === request.clientSpeaker) ? request.clientSpeaker : null;
  const chatDate = result?.messages.map((m) => m.date).filter(Boolean).at(-1);

  const blocked = !text.trim()
    ? "Paste a chat to continue."
    : text.length > MAX_TEXT
      ? `This chat is too long. Paste up to 20,000 characters. It has ${text.length.toLocaleString("en-IN")}.`
      : !result && !parseFailed
        ? "Reading the names in the chat…"
        : speakers.length > 1 && !client
          ? "Choose the client to continue."
          : "";

  useEffect(() => {
    setParseFailed(false);
    if (!text.trim() || text.length > MAX_TEXT) return;
    const timer = window.setTimeout(() => {
      // A failure here only unlocks the button. Pressing it tries again and shows the error.
      parseChat({ text, replies: request.replies }).then(
        (r) => latest.current === text && setParsed({ text, result: r }),
        () => latest.current === text && setParseFailed(true),
      );
    }, 250);
    return () => window.clearTimeout(timer);
  }, [text, request.replies]);

  function change(next: string) {
    setError("");
    onChange({ ...request, text: next });
  }

  function clear() {
    setError("");
    onClear();
    box.current?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || blocked) return;
    setBusy(true);
    setError("");
    const timer = window.setTimeout(() => setSlow(true), 4000);
    try {
      const read = result ?? (await parseChat({ text, replies: request.replies }));
      setParsed({ text, result: read });
      const names = read.speakers.map((s) => s.name);
      const who = names.length === 1 ? names[0] : names.includes(request.clientSpeaker ?? "") ? request.clientSpeaker : null;
      // With two or more names and no choice yet, the button locks again and says so.
      if (names.length < 2 || who) await onReview({ ...request, clientSpeaker: who });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      if (code === "client_required" || code === "unknown_client") onChange({ ...request, clientSpeaker: null });
      else setError(errorText(e));
    } finally {
      window.clearTimeout(timer);
      setSlow(false);
      setBusy(false);
    }
  }

  return (
    <main className="setup">
      <div className="setup-head">
        <h1>Paste the client’s chat</h1>
        {onBack && (
          <button className="button quiet" onClick={onBack}>
            Back to brief
          </button>
        )}
      </div>
      <form className="setup-form" onSubmit={submit} noValidate>
        <div className="setup-paste">
          <div className="field-head">
            <label htmlFor="chat">Request or WhatsApp chat</label>
            {text && (
              <button type="button" className="button quiet small" onClick={clear}>
                Clear
              </button>
            )}
          </div>
          <textarea id="chat" ref={box} value={text} placeholder={"Client: Website chahiye, 3 pages\nMe: Kab tak?\nClient: Jaldi"} onChange={(e) => change(e.target.value)} aria-describedby="chat-help" />
          <p className="hint" id="chat-help">
            Names, dates and line breaks can stay as they are. Nothing is stored on our server.
          </p>
          {!text && (
            <div className="samples">
              <span>No chat at hand?</span>
              {SAMPLES.map((s) => (
                <button type="button" className="button quiet" key={s.name} onClick={() => change(s.text)}>
                  {s.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="setup-rail">
          <fieldset>
            <legend>Client</legend>
            {speakers.length > 1 ? (
              <div className="chips">
                {speakers.map((s) => (
                  <label key={s.name} className="chip">
                    <input
                      type="radio"
                      name="client"
                      checked={client === s.name}
                      onChange={() => {
                        setError("");
                        onChange({ ...request, clientSpeaker: s.name });
                      }}
                    />
                    <Tick />
                    <span>{s.name}</span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="hint">
                {client ? `${client} is the only name, so they are the client.` : result ? "No names found, so every word is read as the client’s." : "The names appear here after you paste."}
              </p>
            )}
          </fieldset>

          <div className="rail-group">
            <h2>Chat date</h2>
            {chatDate ? (
              <p>
                {longDate(chatDate)} <span className="note">From chat</span>
              </p>
            ) : result ? (
              <>
                <label className="date">
                  <span className="hint">No date in this chat. Add the day it was sent, so “kal” can become a real date.</span>
                  <input type="date" value={request.chatDate ?? ""} onChange={(e) => onChange({ ...request, chatDate: e.target.value || null })} />
                </label>
                {request.chatDate && <span className="note">Entered by you</span>}
              </>
            ) : (
              <p className="hint">The date appears here after you paste.</p>
            )}
          </div>

          {aiAvailable && (
            <div className="rail-group">
              <h2>AI help</h2>
              <label className="ai">
                <input type="checkbox" checked={request.useAi ?? false} onChange={(e) => onChange({ ...request, useAi: e.target.checked })} />
                <span>Also use Google Gemini</span>
              </label>
              <p className="hint">Turning this on sends the chat to Google. Free-tier content is used to improve its products.</p>
            </div>
          )}

          <div className="setup-go">
            <button className="button primary" type="submit" disabled={!!blocked} aria-disabled={busy} aria-describedby="setup-status">
              {busy ? "Reviewing…" : "Review chat"}
            </button>
            <p className="hint" id="setup-status" role="status">
              {blocked || (slow ? "The server is waking up. This can take a minute." : "")}
            </p>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </div>
        </div>
      </form>
    </main>
  );
}
