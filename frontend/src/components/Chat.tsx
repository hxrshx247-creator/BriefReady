import { useEffect, useRef, type KeyboardEvent } from "react";
import type { ReviewRequest, ReviewResponse } from "../api/client";
import { cut, speakerName } from "../lib/briefText";
import { bothAnswers, clock, longDate, sourceTag, type View } from "../lib/view";
import { Reply } from "./Reply";
import { calm, type Active } from "./Workspace";

interface Props {
  request: ReviewRequest;
  view: View;
  active: Active | null;
  replying: boolean;
  setReplying: (open: boolean) => void;
  onPick: (itemId: string) => void;
  onReview: (request: ReviewRequest) => Promise<ReviewResponse>;
  onEdit: () => void;
  onStartOver: () => void;
  onBack: () => void;
}

export function Chat({ request, view, active, replying, setReplying, onPick, onReview, onEdit, onStartOver, onBack }: Props) {
  const item = view.items.find((i) => i.id === active?.id);
  const scroller = useRef<HTMLDivElement>(null);
  const replies = request.replies?.length ?? 0;

  // Beside the brief only the chat moves. On its own tab the whole page does.
  useEffect(() => {
    const box = scroller.current;
    const mark = box?.querySelector('mark[data-on="true"]');
    if (!box || !mark || active?.from !== "brief") return;
    if (getComputedStyle(box).overflowY === "auto") {
      const offset = mark.getBoundingClientRect().top - box.getBoundingClientRect().top;
      box.scrollBy({ top: offset - box.clientHeight / 3, behavior: calm() ? "auto" : "smooth" });
    } else mark.scrollIntoView({ block: "center" });
  }, [active]);

  useEffect(() => {
    const box = scroller.current;
    if (box && replies) box.scrollTop = box.scrollHeight;
  }, [replies]);

  const both = item && bothAnswers(item, view.messages);
  const unread = new Set((view.unread ?? []).map((u) => u.messageId));
  const order = (messageId: string) => {
    const first = both?.earlier.messageId === messageId;
    const last = both?.later.messageId === messageId;
    return first && last ? "Earlier and later" : first ? "Earlier" : last ? "Later" : "";
  };

  return (
    <section className="chat" aria-labelledby="chat-title">
      <div className="pane-head">
        <h2 id="chat-title">Chat</h2>
        <div className="row">
          <button className="button plain" onClick={onEdit}>
            Edit chat
          </button>
          <button className="button plain" onClick={onStartOver}>
            New chat
          </button>
        </div>
      </div>

      <div className="messages" ref={scroller}>
        {view.messages.map((m, i) => {
          const before = view.messages[i - 1];
          const spans = view.items.flatMap((it) => it.evidence.filter((e) => e.messageId === m.id).map((e) => ({ ...e, item: it }))).sort((a, b) => a.end - a.start - (b.end - b.start));
          const risky = view.riskyPhrases.filter((r) => r.messageId === m.id);
          const newReply = m.id.startsWith("r") && before?.id.split(".")[0] !== m.id.split(".")[0];
          const place = order(m.id);
          const on = spans.some((s) => s.item.id === active?.id);
          return (
            <div key={m.id} className="turn">
              {newReply && <p className="separator">New reply</p>}
              {!newReply && m.date && m.date !== before?.date && <p className="separator">{longDate(m.date)}</p>}
              <div className={`message ${m.role}`} data-on={on} id={`message-${m.id}`} tabIndex={-1}>
                {(m.role !== "system" || unread.has(m.id)) && (
                  <>
                    <span className="tag">{sourceTag(m.id, view.messages)}</span>
                    <p className="meta">
                      <b>{speakerName(m)}</b>
                      {m.time && <span>{clock(m.time)}</span>}
                      {place && <strong>{place}</strong>}
                      {unread.has(m.id) && <strong>Not read</strong>}
                    </p>
                  </>
                )}
                <p className="words">
                  {cut(m.text, spans).map((piece) => {
                    if (!piece.spans.length) return piece.text;
                    const lit = piece.spans.some((s) => s.item.id === active?.id);
                    // Words behind several points: each press moves to the next one.
                    const at = piece.spans.findIndex((s) => s.item.id === active?.id);
                    const target = piece.spans[(at + 1) % piece.spans.length].item;
                    const pick = () => onPick(target.id);
                    return (
                      <mark
                        key={piece.start}
                        role="button"
                        tabIndex={0}
                        aria-pressed={lit}
                        aria-label={`${piece.text}. Show ${target.label} in the brief`}
                        data-on={lit}
                        data-status={lit ? item?.status : undefined}
                        onClick={pick}
                        onKeyDown={(e: KeyboardEvent) => {
                          if (e.key !== "Enter" && e.key !== " ") return;
                          e.preventDefault();
                          pick();
                        }}
                      >
                        {piece.text}
                      </mark>
                    );
                  })}
                </p>
                {risky.map((r) => (
                  <p className="caution" key={r.start}>
                    “{r.quote}”: {r.meaning}
                  </p>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <Reply request={request} open={replying} setOpen={setReplying} onReview={onReview} />

      {item && (
        <div className="back">
          <button className="button primary" onClick={onBack}>
            Back to brief
          </button>
        </div>
      )}
    </section>
  );
}
