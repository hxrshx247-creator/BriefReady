import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Item } from "../api/client";
import { spotPhrases } from "../lib/phrases";
import { Question, Tick } from "./icons";
import { Status } from "./Status";

/** Fades a section in the first time it is scrolled to. It is only ever hidden once this code is running. */
export function Reveal({ className = "", children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    const el = box.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || el.getBoundingClientRect().top < innerHeight) return;
    setWaiting(true);
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setWaiting(false);
        seen.disconnect();
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return (
    <section ref={box} className={`part ${className}`} data-waiting={waiting}>
      {children}
    </section>
  );
}

const CHAT = [
  { you: false, text: "Home, menu aur contact page chahiye" },
  { you: true, text: "Online ordering bhi chahiye?" },
  { you: false, text: "Dekhte hain" },
  { you: false, text: "Photos main bhej dunga. Kal tak ho jayega?" },
  { you: true, text: "Hosting main arrange kar dunga" },
  { you: false, text: "Budget 8-10k" },
];

/** `at`: the message after which the row can be judged. */
const ROWS: { name: string; why: string; status: Item["status"]; at: number }[] = [
  { name: "Pages and features", why: "Page list agreed, online ordering still unclear", status: "unclear", at: 3 },
  { name: "Content", why: "Photos agreed, text not discussed", status: "unclear", at: 4 },
  { name: "Deadline", why: "“Kal tak ho jayega?” was asked, not settled", status: "unclear", at: 4 },
  { name: "Domain and hosting", why: "Hosting was your offer", status: "unclear", at: 5 },
  { name: "Budget", why: "“8-10k” is a range", status: "unclear", at: 6 },
  { name: "Approval and revisions", why: "Nobody brought it up", status: "missing", at: 7 },
];
const LAST = 7;

/** The chat plays out as the page scrolls, and each decision gets its label when the words for it arrive. */
export function Story() {
  const section = useRef<HTMLElement>(null);
  const [step, setStep] = useState(LAST);

  useEffect(() => {
    // The same condition as in landing.css. Otherwise the finished picture simply stands on the page.
    const pinned = matchMedia("(min-height: 640px) and (prefers-reduced-motion: no-preference)");
    const update = () => {
      const { top, height } = section.current!.getBoundingClientRect();
      const progress = -top / (height - innerHeight);
      setStep(pinned.matches ? Math.min(LAST, Math.max(0, Math.floor(progress * (LAST + 1)) + 1)) : LAST);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <section className="story" id="story" ref={section} aria-labelledby="story-title">
      <div className="story-frame">
        <h2 className="numbered" id="story-title" tabIndex={-1}>
          <span>1</span>{" "}
          <span>
            Sounds agreed.{" "}
            <span className="fade" key={String(step === LAST)}>
              {step === LAST ? "Nothing is ready to quote." : "Is it?"}
            </span>
          </span>
        </h2>
        <div className="story-progress" aria-hidden="true">
          <i style={{ transform: `scaleX(${step / LAST})` }} />
        </div>
        <div className="story-columns">
          <ol className="story-chat">
            {CHAT.map((m, i) => (
              <li key={m.text} data-you={m.you} data-on={step > i}>
                <span className="tag">M{i + 1}</span>
                <span>
                  <span className="sr-only">{m.you ? "You: " : "Client: "}</span>
                  {m.text}
                </span>
              </li>
            ))}
          </ol>
          <ol className="story-rows">
            {ROWS.map((r, i) => (
              <li key={r.name} data-on={step >= r.at}>
                <span className="story-number">{i + 1}</span>
                <span>
                  {r.name}
                  <small>{r.why}</small>
                </span>
                <Status status={r.status} />
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

const QUIZ = [
  { who: "Client", text: "Dekhte hain", yes: false, why: "“We’ll see” settles nothing." },
  { who: "Client", text: "Home, menu aur contact page chahiye", yes: true, why: "Firm, specific and from the client." },
  { who: "Client", text: "Budget 8-10k", yes: false, why: "It is a range, and nobody said what it covers." },
  { who: "You", text: "Hosting main arrange kar dunga", yes: false, why: "That is your offer, not the client’s yes." },
];

export function Quiz() {
  const [at, setAt] = useState(0);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [score, setScore] = useState(0);
  const next = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const line = QUIZ[at];
  const last = at === QUIZ.length - 1;

  function choose(yes: boolean) {
    setAnswer(yes);
    if (yes === line.yes) setScore((s) => s + 1);
    requestAnimationFrame(() => next.current?.focus({ preventScroll: true }));
  }

  function onward() {
    setAt(last ? 0 : at + 1);
    if (last) setScore(0);
    setAnswer(null);
    requestAnimationFrame(() => first.current?.focus({ preventScroll: true }));
  }

  return (
    <>
      <div className="quiz-line" key={at}>
        <p className="hint">
          {line.who}, line {at + 1} of {QUIZ.length}
        </p>
        <blockquote>“{line.text}”</blockquote>
      </div>
      <div className="quiz-answer">
        {answer === null ? (
          <div className="row">
            <button ref={first} className="button outline" onClick={() => choose(true)}>
              <Tick /> It’s a yes
            </button>
            <button className="button outline" onClick={() => choose(false)}>
              <Question /> Not a yes
            </button>
          </div>
        ) : (
          <button ref={next} className="button outline" onClick={onward}>
            {last ? "Play again" : "Next line"}
          </button>
        )}
        <p role="status">
          {answer !== null && (
            <span className="fade">
              <strong>{answer === line.yes ? "Right." : "Not quite."}</strong> {line.why}
              {last && ` You got ${score} of ${QUIZ.length}.`}
            </span>
          )}
        </p>
      </div>
    </>
  );
}

const HEARD = [
  { name: "Online ordering", heard: "Yes", said: "“Dekhte hain”" },
  { name: "Deadline", heard: "Tomorrow", said: "“Kal tak?”" },
  { name: "Budget", heard: "₹10k, all in", said: "“8-10k”" },
  { name: "Hosting", heard: "Sorted", said: "Your offer" },
];

export function Slider() {
  const [shown, setShown] = useState(50);
  return (
    <div>
      <div className="wipe" style={{ "--heard": `${100 - shown}%` } as CSSProperties}>
        <div className="heard">
          <h3>What you heard</h3>
          {HEARD.map((r) => (
            <p key={r.name}>
              {r.name} <b>{r.heard}</b>
            </p>
          ))}
        </div>
        <div className="said">
          <h3>What was agreed</h3>
          {HEARD.map((r) => (
            <p key={r.name}>
              {r.name}
              <span className="label unclear">
                <Question />
                <span className="sr-only">Unclear: </span>
                {r.said}
              </span>
            </p>
          ))}
        </div>
      </div>
      <input
        type="range"
        min="0"
        max="100"
        step="5"
        value={shown}
        onChange={(e) => setShown(Number(e.target.value))}
        aria-label="Reveal what was agreed"
        aria-valuetext={`${shown}% of what was agreed is showing`}
      />
    </div>
  );
}

const TRY = ["Kal tak kar do, simple sa", "Zomato jaisa chahiye", "Payment baad mein, dekhte hain"];

export function TryIt() {
  const [text, setText] = useState(TRY[0]);
  const pieces = spotPhrases(text);
  const caught = pieces.filter((p) => p.meaning);
  return (
    <div className="try">
      <label htmlFor="try">Type like a client</label>
      <textarea id="try" rows={2} maxLength={300} value={text} placeholder="Jaldi kar do…" onChange={(e) => setText(e.target.value)} />
      <div className="row">
        {TRY.map((t) => (
          <button key={t} className="button outline" onClick={() => setText(t)}>
            {t}
          </button>
        ))}
      </div>
      <p className="try-echo" aria-hidden="true">
        {pieces.map((p, i) => (p.meaning ? <b key={i}>{p.text}</b> : p.text))}
      </p>
      <p role="status">
        {!text.trim()
          ? "Nothing typed yet."
          : caught.length
            ? `Caught ${caught.length === 1 ? "1 risky phrase" : `${caught.length} risky phrases`}. Ask before you quote.`
            : "No risky phrase spotted. That still does not make it confirmed."}
      </p>
      <ul>
        {caught.map((p, i) => (
          <li key={i}>
            <strong>“{p.text}”</strong> {p.meaning}
          </li>
        ))}
      </ul>
      <p className="hint">This box only spots risky phrases. The full review checks every point against the client’s words.</p>
    </div>
  );
}
