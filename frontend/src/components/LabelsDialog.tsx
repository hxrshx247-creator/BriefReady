import { useRef } from "react";
import { Status } from "./Status";

export function LabelsDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className="link" onClick={() => dialog.current?.showModal()}>
        How labels work
      </button>
      <dialog
        ref={dialog}
        className="dialog"
        aria-labelledby="labels-title"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      >
        <div className="dialog-body">
          <h2 id="labels-title">How labels work</h2>
          <p>A point is Confirmed only when it passes all five checks.</p>
          <ul>
            <li>The quote is in the chat, word for word.</li>
            <li>The client said it, or clearly said yes to it.</li>
            <li>Every number and date is in the quote.</li>
            <li>The wording is firm. “Dekhte hain” is not.</li>
            <li>Nothing else in the chat contradicts it.</li>
          </ul>
          <dl>
            <dt>
              <Status status="unclear" />
            </dt>
            <dd>Someone mentioned it, but it failed a check.</dd>
            <dt>
              <Status status="missing" />
            </dt>
            <dd>No words about it were found.</dd>
          </dl>
          <p>
            <span className="yours-mark" /> marks words that are yours, not the client’s. <span className="reply-mark" /> marks what the newest reply changed.
          </p>
          <p>A section is Confirmed when every point in it is. If you edit a Confirmed point it becomes Unclear, because the client’s quote no longer backs it.</p>
          <form method="dialog">
            <button className="button primary">Close</button>
          </form>
        </div>
      </dialog>
    </>
  );
}
