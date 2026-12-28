import { Arrow } from "./icons";
import { Status } from "./Status";

interface Props {
  busy: boolean;
  error: string;
  onStart: () => void;
  onExample: () => void;
}

export function Landing({ busy, error, onStart, onExample }: Props) {
  return (
    <main className="landing">
      <div className="landing-top">
        <h1>
          A friendly chat is <br />
          not an agreement
        </h1>
        <p className="lead">
          Paste a client’s chat, in English or Hinglish. BriefReady sorts it into a brief: what they agreed to in their own words, what is still unclear, and what to ask before you quote.
        </p>
        <div className="landing-actions">
          <button className="button primary large" onClick={onStart}>
            Review a chat <Arrow />
          </button>
          <button className="button outline large" onClick={onExample} aria-disabled={busy}>
            {busy ? "Opening the example…" : "Try the Ravi Sweets example"}
          </button>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <p className="hint">No sign-in. Your chat is not stored on our server.</p>
        </div>
      </div>

      <section className="fields" aria-label="How three parts of the Ravi Sweets chat become a brief">
        <article className="field confirmed">
          <div className="said">
            <p className="who">
              <span className="tag">M1</span> Ravi Sweets
            </p>
            <blockquote>Home, menu aur contact page chahiye</blockquote>
          </div>
          <div className="became">
            <p>
              Pages <strong>Home, Menu, Contact</strong>
            </p>
            <Status status="confirmed" />
          </div>
        </article>
        <article className="field unclear">
          <div className="said">
            <p className="who">
              <span className="tag">M3</span> Ravi Sweets
            </p>
            <blockquote>
              <span className="doubt">Dekhte hain</span>
            </blockquote>
          </div>
          <div className="became">
            <p>
              Online ordering <strong>“We’ll see” is not a yes</strong>
            </p>
            <Status status="unclear" />
          </div>
        </article>
        <article className="field missing">
          <div className="said">
            <p className="who">No message</p>
            <p className="silence">Domain name: not discussed</p>
          </div>
          <div className="became">
            <p>
              Domain <strong>Ask before you quote</strong>
            </p>
            <Status status="missing" />
          </div>
        </article>
      </section>
    </main>
  );
}
