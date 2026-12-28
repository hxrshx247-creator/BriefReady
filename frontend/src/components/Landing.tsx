import { StatusLabel } from "./StatusLabel";

interface Props {
  busy: boolean;
  error: string;
  onStart: () => void;
  onExample: () => void;
}

export function Landing({ busy, error, onStart, onExample }: Props) {
  return (
    <main className="landing">
      <div className="landing-words">
        <h1>A friendly chat is not an agreement</h1>
        <p className="lead">
          Paste a client’s request or WhatsApp chat, in English or Hinglish. BriefReady shows what they confirmed in their own words, what is still unclear, and what to ask before you quote.
        </p>
        <div className="landing-actions">
          <button className="button primary" onClick={onStart}>
            Review a chat
          </button>
          <button className="button quiet" onClick={onExample} aria-disabled={busy}>
            {busy ? "Opening the example…" : "Try the Ravi Sweets example"}
          </button>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <p className="privacy">No sign-in. Your chat is not stored on our server.</p>
      </div>

      <section className="landing-chat" aria-label="Example: three points from the Ravi Sweets chat">
        <figure className="fragment">
          <blockquote>Home, menu aur contact page chahiye</blockquote>
          <figcaption>
            <span>Pages</span>
            <StatusLabel status="confirmed" />
          </figcaption>
        </figure>
        <figure className="fragment soft">
          <blockquote>
            <span className="sweep">Dekhte hain</span>
          </blockquote>
          <figcaption>
            <span>Online ordering</span>
            <StatusLabel status="unclear" />
          </figcaption>
        </figure>
        <figure className="fragment absent">
          <p>Domain name: not discussed</p>
          <figcaption>
            <span>Domain</span>
            <StatusLabel status="missing" />
          </figcaption>
        </figure>
      </section>
    </main>
  );
}
