import { useEffect, useRef } from "react";
import type { ReviewResponse } from "../api/client";
import { cut, speakerName } from "../lib/briefText";

interface Props {
  review: ReviewResponse;
  active: string | null;
  onEdit: () => void;
  onBack: () => void;
}

export function Chat({ review, active, onEdit, onBack }: Props) {
  const item = review.items.find((i) => i.id === active);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = scroller.current;
    const mark = box?.querySelector("mark.evidence");
    if (!box || !mark) return;
    const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    // Beside the brief, only the chat moves. On a phone the whole page does.
    if (getComputedStyle(box).overflowY === "auto") {
      const offset = mark.getBoundingClientRect().top - box.getBoundingClientRect().top;
      box.scrollBy({ top: offset - box.clientHeight / 2, behavior });
    } else mark.scrollIntoView({ block: "center", behavior });
  }, [active]);

  return (
    <section className="chat" aria-labelledby="chat-title">
      <div className="section-head">
        <h2 id="chat-title">Original chat</h2>
        <button className="button quiet" onClick={onEdit}>
          Edit chat
        </button>
      </div>
      {item && (
        <p className="showing">
          <span>
            Showing the words behind <strong>{item.label}</strong>
          </span>
          <button className="link narrow-only" onClick={onBack}>
            Back to the brief
          </button>
        </p>
      )}
      <div className="messages" ref={scroller}>
        {review.messages.map((m, i) => {
          const evidence = (item?.evidence ?? []).filter((e) => e.messageId === m.id).map((e) => ({ ...e, kind: "evidence" as const }));
          const risky = review.riskyPhrases.filter((r) => r.messageId === m.id);
          const pieces = cut(m.text, [...evidence, ...risky.map((r) => ({ ...r, kind: "risky" as const }))]);
          const before = review.messages[i - 1];
          const reply = m.id.startsWith("r");
          const firstOfReply = reply && before?.id.split(".")[0] !== m.id.split(".")[0];
          const showName = firstOfReply || !before || before.speaker !== m.speaker || before.role !== m.role;
          return (
            <div key={m.id} className={`message ${m.role}`}>
              {firstOfReply && <p className="divider">Client’s reply</p>}
              {showName && m.role !== "system" && (
                <p className="speaker">
                  {speakerName(m)}
                  {m.role === "client" && m.speaker && m.speaker.toLowerCase() !== "client" && " (client)"}
                </p>
              )}
              <p className="bubble">
                {pieces.map((p) => {
                  const isEvidence = p.spans.some((s) => s.kind === "evidence");
                  const isRisky = p.spans.some((s) => s.kind === "risky");
                  if (!isEvidence && !isRisky) return p.text;
                  return (
                    <mark key={p.start} className={`${isEvidence ? "evidence" : ""} ${isRisky ? "risky" : ""}`} data-status={isEvidence ? item?.status : undefined}>
                      {p.text}
                    </mark>
                  );
                })}
              </p>
              {risky.length > 0 && (
                <ul className="notes" aria-label="Risky phrases">
                  {risky.map((r) => (
                    <li key={r.start}>
                      <strong>“{r.quote}”</strong> {r.meaning}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
