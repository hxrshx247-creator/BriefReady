import { Arrow } from "./icons";
import { Quiz, Reveal, Slider, Story, TryIt } from "./LandingParts";
import { Status } from "./Status";
import { calm } from "./Workspace";

interface Props {
  busy: boolean;
  error: string;
  onStart: () => void;
  onExample: () => void;
}

export function Landing({ busy, error, onStart, onExample }: Props) {
  function watch() {
    document.getElementById("story")?.scrollIntoView({ behavior: calm() ? "auto" : "smooth" });
    document.getElementById("story-title")?.focus({ preventScroll: true });
  }

  return (
    <main className="landing">
      <div className="hero">
        <h1>
          A friendly chat is <br />
          not an agreement.
        </h1>
        <p className="lead">
          Paste a client’s chat, in English or Hinglish. BriefReady sorts it into a brief: what they agreed to in their own words, what is still unclear, and what to ask before you quote.
        </p>
        <div className="hero-actions">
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
        <ul className="proof" aria-label="How three parts of a chat become a brief">
          <li>
            <q>Home, menu aur contact page chahiye</q>
            <p>Pages: Home, Menu, Contact</p>
            <Status status="confirmed" />
          </li>
          <li>
            <q>Dekhte hain</q>
            <p>Online ordering: “we’ll see” is not a yes</p>
            <Status status="unclear" />
          </li>
          <li>
            <span>No message</span>
            <p>Domain name: ask before you quote</p>
            <Status status="missing" />
          </li>
        </ul>
        <button className="link watch" onClick={watch}>
          Watch it catch a “maybe”
        </button>
      </div>

      <Story />

      <Reveal className="quiz">
        <div className="part-head">
          <h2 className="numbered">
            <span>2</span> <span>Is it a yes?</span>
          </h2>
          <p>Four lines from the same chat. You decide which ones you could quote on.</p>
        </div>
        <Quiz />
      </Reveal>

      <Reveal>
        <div className="part-head">
          <h2 className="numbered">
            <span>3</span> <span>Drag to see what they really said</span>
          </h2>
          <p>The same four points, before and after a second look at the chat.</p>
        </div>
        <Slider />
      </Reveal>

      <Reveal>
        <div className="part-head">
          <h2 className="numbered">
            <span>4</span> <span>Try to sneak a “maybe” past it</span>
          </h2>
          <p>Write what your last client wrote, or pick a line.</p>
        </div>
        <TryIt />
      </Reveal>

      <Reveal className="close">
        <h2>
          Ask first. <br />
          Quote after.
        </h2>
        <button className="button primary large" onClick={onStart}>
          Review a chat <Arrow />
        </button>
      </Reveal>
    </main>
  );
}
