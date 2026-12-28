import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, parseChat, type ParseResponse, type ReviewRequest, type ReviewResponse } from "../api/client";
import { errorText } from "../App";
import { SAMPLES } from "../lib/samples";
import { longDate } from "../lib/view";
import { Arrow, Tick } from "./icons";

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
  const chatDate = result?.messages
    .map((m) => m.date)
    .filter(Boolean)
    .at(-1);

  const lines = result?.messages.filter((m) => !m.system).length ?? 0;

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

  const step = (done: boolean, number: number) => (
    <span className={`step ${done ? "confirmed" : "missing"}`}>
      {number}
      <span className="sr-only">{done ? "Done" : "To do"}</span>
    </span>
  );

  return (
    <main>
      <form className="setup" onSubmit={submit} noValidate>
        <section className="sheet">
          <div className="sheet-head">
            {step(!!result, 1)}
            <div>
              <h1>
                <label htmlFor="chat">Paste the client’s chat</label>
              </h1>
              <p id="chat-help">A WhatsApp export or a one-line request. Keep the names, dates and line breaks.</p>
            </div>
          </div>
          <textarea
            id="chat"
            ref={box}
            value={text}
            placeholder={"Client: Website chahiye, 3 pages\nMe: Kab tak?\nClient: Jaldi"}
            onChange={(e) => change(e.target.value)}
            aria-describedby="chat-help"
          />
          <div className="sheet-foot">
            {text ? (
              <p className="hint">
                {result && `Read ${lines === 1 ? "1 message" : `${lines} messages`}${speakers.length ? ` from ${speakers.length === 1 ? "1 person" : `${speakers.length} people`}` : ""}. `}
                Nothing is stored on our server.
              </p>
            ) : (
              <>
                <span>No chat at hand?</span>
                {SAMPLES.map((s) => (
                  <button type="button" className="button outline" key={s.name} onClick={() => change(s.text)}>
                    {s.name}
                  </button>
                ))}
              </>
            )}
            <div className="row">
              {text && (
                <button type="button" className="button plain" onClick={clear}>
                  Clear
                </button>
              )}
              {onBack && (
                <button type="button" className="button plain" onClick={onBack}>
                  Back to brief
                </button>
              )}
            </div>
          </div>
        </section>

        <div className="rail">
          <fieldset className="rail-step">
            {step(!!result && !(speakers.length > 1 && !client), 2)}
            <legend>Who is the client?</legend>
            {speakers.length > 1 ? (
              <div className="people">
                {speakers.map((s) => (
                  <label key={s.name} className="person">
                    <input
                      type="radio"
                      name="client"
                      checked={client === s.name}
                      onChange={() => {
                        setError("");
                        onChange({ ...request, clientSpeaker: s.name });
                      }}
                    />
                    <span className="square">
                      <Tick />
                    </span>
                    <span className="person-name">{s.name}</span>
                    <span className="hint">{s.messageCount === 1 ? "1 message" : `${s.messageCount} messages`}</span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="rail-text">
                {client ? `${client} is the only name, so they are the client.` : result ? "No names found, so every word is read as the client’s." : "The names in the chat will appear here."}
              </p>
            )}
          </fieldset>

          <div className="rail-step">
            {step(!!(chatDate || (result && request.chatDate)), 3)}
            <h2>When was it sent?</h2>
            {chatDate ? (
              <p className="rail-text">
                <strong>{longDate(chatDate)}</strong> From chat
              </p>
            ) : result ? (
              <div className="rail-text">
                <label className="date">
                  <span>No date in this chat. Adding it is optional, and turns “kal” into a real date to check.</span>
                  <input type="date" value={request.chatDate ?? ""} onChange={(e) => onChange({ ...request, chatDate: e.target.value || null })} />
                </label>
                {request.chatDate && (
                  <p className="yours">
                    <span className="yours-mark" /> Entered by you
                  </p>
                )}
              </div>
            ) : (
              <p className="rail-text">The date in the chat will appear here.</p>
            )}
          </div>

          <div className="rail-ai">
            {aiAvailable ? (
              <>
                <label className="ai">
                  <input type="checkbox" checked={request.useAi ?? false} onChange={(e) => onChange({ ...request, useAi: e.target.checked })} />
                  <span>Also use Google Gemini</span>
                </label>
                <p className="hint">Turning this on sends the chat to Google. Free-tier content is used to improve its products.</p>
              </>
            ) : (
              <p className="hint">AI is off. Fixed rules read the chat, and nothing goes to an AI service.</p>
            )}
          </div>

          <div className="go">
            <button className="go-button" type="submit" disabled={!!blocked} aria-disabled={busy} aria-describedby="setup-status">
              <span>{busy ? "Reviewing…" : "Review chat"}</span>
              <Arrow />
            </button>
            <p id="setup-status" role="status">
              {blocked || (slow ? "The server is waking up. This can take a minute." : "Ready to review.")}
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
