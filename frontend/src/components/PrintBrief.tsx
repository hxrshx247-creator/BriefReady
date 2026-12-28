import { createPortal } from "react-dom";
import type { ReviewResponse } from "../api/client";
import type { Edits } from "../api/draft";
import { longDate, type View, type ViewItem } from "../lib/view";

interface Props {
  client: string | null;
  review: ReviewResponse;
  view: View;
  edits: Edits;
}

/** The page behind "Save as PDF": what the client agreed to, what is open, and a line for them to confirm.
 *  It goes to the client, so it speaks to them and never passes the user's words off as theirs. */
export function PrintBrief({ client, review, view, edits }: Props) {
  const agreed = view.items.filter((i) => i.status === "confirmed" && !i.excluded);
  const excluded = view.items.filter((i) => i.excluded);
  const open = view.items.filter((i) => i.status !== "confirmed");
  const yours = open.filter((i) => i.edit !== undefined);
  const date = view.messages.find((m) => m.date)?.date;
  const quotes = (item: ViewItem) =>
    item.evidence.filter((e) => view.messages.find((m) => m.id === e.messageId)?.role === "client").map((e) => `“${e.quote}”`).join(", ");
  const asked = new Set(review.questions.flatMap((q) => q.itemIds));
  const rest = open.filter((i) => !asked.has(i.id) && i.edit === undefined);

  return createPortal(
    <article className="print-brief" aria-hidden="true">
      <h1>{client ? `Project brief for ${client}` : "Project brief"}</h1>
      <p>{date ? `Based on the chat of ${longDate(date)}` : "Based on the client’s messages"}</p>

      {agreed.length > 0 && (
        <section>
          <h2>Agreed</h2>
          <table>
            <thead>
              <tr>
                <th>Point</th>
                <th>Agreed</th>
                <th>In the client’s words</th>
              </tr>
            </thead>
            <tbody>
              {agreed.map((i) => (
                <tr key={i.id}>
                  <td>{i.label}</td>
                  <td>{i.value}</td>
                  <td>{quotes(i)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {excluded.length > 0 && (
        <section>
          <h2>Not included</h2>
          <ul>
            {excluded.map((i) => (
              <li key={i.id}>
                {i.label} ({quotes(i)})
              </li>
            ))}
          </ul>
        </section>
      )}
      {(yours.length > 0 || edits.addedItems.length > 0) && (
        <section>
          <h2>Proposed, not yet agreed</h2>
          <ul>
            {yours.map((i) => (
              <li key={i.id}>
                {i.label}: {i.edit}
              </li>
            ))}
            {edits.addedItems.map((i) => (
              <li key={i.id}>
                {i.label}: {i.value}
              </li>
            ))}
          </ul>
        </section>
      )}
      {(review.questions.length > 0 || rest.length > 0) && (
        <section>
          <h2>Still to decide</h2>
          <ol>
            {review.questions.map((q) => (
              <li key={q.id}>{edits.questions[q.id]?.en ?? q.text.en}</li>
            ))}
            {rest.map((i) => (
              <li key={i.id}>{i.label}</li>
            ))}
          </ol>
        </section>
      )}
      <section className="sign">
        <h2>Client to confirm</h2>
        <p>
          The points under “Agreed”{excluded.length > 0 && " and “Not included”"} are correct.{open.length > 0 && " The points under “Still to decide” are open, and are not part of the quote yet."}
        </p>
        <dl>
          {["Name", "Signature", "Date"].map((field) => (
            <div key={field}>
              <dd />
              <dt>{field}</dt>
            </div>
          ))}
        </dl>
      </section>
    </article>,
    document.body,
  );
}
