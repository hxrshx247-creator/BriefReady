# BriefReady build contract, v1.2.0

This is what the frontend and backend agree on for Round 2. The page 8 chat, the organisers' vague one-line request and the client's reply all have worked samples.

**The rule for changes:** edit `backend/app/contract.py` first, then regenerate the other files (last section). Do not hand-edit `openapi.json` or `schema.d.ts`. New fields are fine at any time. Renaming, removing or changing the meaning of a field needs both sides changed in the same commit.

## Who does what

| Backend decides | Frontend decides |
| --- | --- |
| Splitting the chat into messages and speakers | Which speaker is the client (the user picks) |
| Every label, value, reason and quote | How they look and where they sit |
| Which questions to ask and their order | English or Hinglish, and the user's edits |
| The count out of 6 | Copying, and saving the draft in the browser |

The frontend never works out a label itself. The backend never stores or logs a chat.

## The calls

All JSON is camelCase. Locally the backend runs on port 8000 and the frontend on 5173.

| Call | Send | Get back | When |
| --- | --- | --- | --- |
| `GET /api/health` | nothing | `status`, `contractVersion`, `aiAvailable` | Page load. Also wakes a sleeping server |
| `POST /api/parse` | `text`, `replies?` | `format`, `messages`, `speakers`, `needsClientChoice` | After a paste |
| `POST /api/review` | `text`, `replies?`, `clientSpeaker?`, `chatDate?`, `useAi?` | The whole brief | Review is pressed, or a reply is added |

1. The user pastes text and the frontend calls `parse`.
2. If `needsClientChoice` is true, show the names and ask who the client is. Otherwise go straight to `review`.
3. Show the `review` answer.
4. To add the client's answer, append it to `replies` and call `review` again with everything. The server remembers nothing.

Limits: 20,000 characters of text, 10 replies, 5,000 characters per reply.

## Who is the client

- Text with no names (`plain`): every word is the client's.
- One name: that person is the client. `clientSpeaker` may be left out.
- Two or more names: `clientSpeaker` is required and must match a name exactly.
- A reply with no names is the client's. A reply pasted with names is split like the chat, so a freelancer's line inside it is still not the client's.
- Names from the chat and the replies are counted together.

Each message has a `date` (`YYYY-MM-DD`) and a `time` (24-hour `HH:MM`), taken from the WhatsApp header, or `null`.

`chatDate` is optional: the day of the chat, entered by the user. It fills in `date` for chat messages that have none, so "kal" can become a real day in the question. It never overrides a date in the chat, never applies to replies (they were sent later), and never confirms anything. `parse` does not take it.

Each message in a review has a `role`: `client`, `other` or `system` (a notice such as `<Media omitted>`, which is never evidence).

## Items: the lines of the brief

| Status | `value` | `evidence` | `reason.code` |
| --- | --- | --- | --- |
| `confirmed` | set | at least one client quote | `client_said`, `client_agreed` |
| `unclear` | `null` | at least one quote | `not_client`, `soft_reply`, `vague_wording`, `ambiguous_date`, `range_given`, `only_asked`, `details_missing`, `contradiction` |
| `missing` | `null` | empty | `not_mentioned` |

Show `null` as "To be confirmed". `reason.text` is ready to display.

These ten items are in **every** review:

| Decision (fixed order) | Items |
| --- | --- |
| `pages_features` | `pages.list` |
| `content` | `content.text`, `content.images` |
| `deadline` | `deadline.date` |
| `domain_hosting` | `domain.name`, `hosting.provider` |
| `budget` | `budget.amount`, `budget.includes` |
| `approval_revisions` | `approval.person`, `revisions.count` |

Others appear only when mentioned: `feature.<slug>` counts towards `pages_features`. `project.<slug>`, `style.<slug>` and `other.<slug>` have `decision: null` and never affect the count. `other` is for client words the rules could not place, or could not read (such as Devanagari), so that nothing is silently dropped. Its `label` is the client's own words.

- A decision is settled when **all** its items are confirmed. That is why page 8 shows 0 of 6 even though Pages is confirmed: online ordering is still open.
- Item ids must stay the same from one review to the next, because the user's edits are attached to them.
- `excluded: true` means the client clearly said no. It is confirmed, but it stays off the checklist. Show it as "Not included".
- When the client agrees to the freelancer's offer, `evidence` holds both the offer and the yes.
- A firm answer in a later reply replaces what the chat said before it. Two firm answers that disagree inside the chat, or inside one reply, are a `contradiction`.

## Highlighting quotes

`start` and `end` count the way JavaScript does, so the frontend uses `message.text.slice(start, end)` and always gets `quote`. **Python counts emoji differently.** The backend must build quotes with `Span.find(...)` and never with plain `str.index`. The `coaching-ready` sample has emoji before its quotes to catch this.

`riskyPhrases` is the Kal Check: the same kind of quote plus a `meaning`, for underlining words such as "kal" and "dekhte hain".

## What could not be read

`unread` lists the messages the rules could not read, in chat order: `messageId` and a `kind` (`voice`, `photo`, `video`, `document`, `media` when WhatsApp did not say, `deleted`, or `script` for words not in English letters). The screen shows the list, because a decision may be in one of them. They are never evidence, and nothing is guessed from them. A caption under a photo is still read. Stickers and missed calls are not listed.

A client who takes something back ("rehne do") contradicts their earlier yes. If the words do not say what is taken back, the rules use the feature just discussed, or the only one the client asked for. Otherwise the message is listed as an unclear `other` item.

A budget in dollars or another currency stays unclear. It never becomes rupees.

## Checklist and questions

- `deliverables` come only from confirmed items that are not excluded. If the list is empty, say that nothing is confirmed yet.
- `questions` has at most five, most important first, each in `en` and `hinglish`. One question can cover several items, and only open ones. Its id is `q.` plus its first item id.
- If anything among the six decisions is open, there is at least one question.

## Edits

Keep the server's answer untouched and store changes beside it, using the shapes in `frontend/src/api/draft.ts`.

- To mark an answer that a numbered reply gives ("2. abhi nahi"), the backend uses the questions it generated itself, so keep their order when the user copies them.
- A Confirmed value or a deliverable that the user rewords shows "Edited by you". A gap the user fills, or a line they add, shows "Added by you".
- **An edit can never make anything Confirmed.** Only the client's words can.
- Editing a Confirmed value shows it as Unclear, because the quote no longer backs it. The frontend works this out on screen: the label, group, count, readiness and checklist all follow, and "Use the client's words" restores the confirmed value. The server's answer is not changed, and edits are never sent to the server.
- After a new review, edits stay on the lines with the same id. If the server now has a confirmed value for an edited line, the edit still counts as Unclear. Show both and let the user choose.
- Hide the edits for ids that are gone, but do not delete them.

**Copied brief**, in this order, leaving out empty sections: Confirmed, Not included, Unclear (with the quote), Still missing, Not read, Added by you, Deliverables, Questions for the client, Original request word for word. These lines end with "(edited by you)" or "(added by you)" to match. The brief, checklist and questions each have their own copy button too.

## Errors

Every error has the same shape: `{"error": {"code": "...", "message": "..."}}`. `message` is safe to show.

| Code | HTTP | What the screen does |
| --- | --- | --- |
| `empty_text` | 422 | Message under the paste box |
| `text_too_long` | 422 | Message under the paste box |
| `client_required`, `unknown_client` | 422 | Open the client picker |
| `invalid_request` | 422 | A bug on our side. Show the message |
| `not_found` | 404 | A bug on our side. Show the message |
| `internal_error` | 500 | Message with a Try again button. Keep the text |
| `network`, `timeout` | none | Made by `client.ts`. Same as above |

An AI failure is not an error. The review still arrives, made from rules only, with `ai: "failed"`. `useAi` is off unless the user turns it on, and the switch is hidden when `aiAvailable` is false.

## Settings

| Name | Where | Meaning |
| --- | --- | --- |
| `VITE_API_URL` | Frontend | Backend address. Leave empty when both share one address |
| `ALLOWED_ORIGINS` | Backend | Frontend addresses, separated by commas. Needed only when the addresses differ |
| `GEMINI_API_KEY` | Backend | Optional. Never put it in a `VITE_` setting, because those are public |

## Samples

Files are in `contract/fixtures/`. Each has a `request`, its `parse` answer and its `review` answer.

| File | What it proves | Settled |
| --- | --- | --- |
| `vague-request` | A one-line request with no names | 0 of 6 |
| `sweet-shop` | The page 8 chat | 0 of 6 |
| `sweet-shop-reply` | The client answers four questions and refuses a feature | 5 of 6 |
| `coaching-ready` | Emoji, and a yes to the freelancer's offer | 6 of 6 |

The mock and the real server both return exactly these. `backend/tests/test_review.py` checks it.

## How each side starts

**Backend:** write `parse(ParseRequest) -> ParseResponse` and `review(ReviewRequest) -> ReviewResponse`, then `app = create_app(parse, review)`. Raise `ContractError("client_required")` or `ContractError("unknown_client")` when needed. Build the answer with `ReviewResponse.assemble(...)`, which works out the decisions and the count. This is done: run `uvicorn app.main:app --port 8000`. Drop or downgrade a bad claim before that step, because a response that breaks a rule raises an error.

**Frontend:** run the mock, set `VITE_API_URL=http://localhost:8000`, and call only the functions in `frontend/src/api/client.ts`. Switching to the real backend changes no frontend code.

```bash
cd backend
pip install -r requirements-dev.txt
uvicorn app.mock:app --reload --port 8000   # mock server
python -m pytest                            # contract tests
python export_openapi.py                    # after any contract change
npx openapi-typescript@7 ../contract/openapi.json -o ../frontend/src/api/schema.d.ts
```

## Changes from the Round 1 plan

Keep this list for the submission.

- Added a separate `parse` step, so the user can pick the client before the review.
- A clear "no" from the client now counts as a settled decision and is listed as "Not included". Not yet approved. `CLEAR_NO_SETTLES` in `checks.py` switches it off.
- A firm later reply can settle an earlier contradiction. In the plan, any contradiction stayed unclear. Not yet approved. `REPLY_SETTLES_CONTRADICTION` in `checks.py` switches it off.
- Both halves are hosted on Vercel at one address, instead of Vercel plus Render. Render's free servers sleep after 15 minutes and take about a minute to wake, which a visitor would see as a stalled page.
- A budget outside the range the client gave earlier is now a contradiction. "8-10k", then "7k se zyada nahi", used to be confirmed at ₹7,000. The question names both amounts.
- The sample chat is the plan's Ravi Sweets example plus one later message, "Budget 7k se zyada nahi". The fixtures keep the plan's six messages. If the server does not answer in 2.5 seconds, the page opens a saved result for the sample and says so.
- The brief lists voice notes, photos, files, deleted messages and other scripts it could not read, instead of leaving them out.
- "Haan chahiye", then "rehne do" is shown as two different answers, and the question names both.
- The brief can be saved as a PDF with a "Client to confirm" line.
- The screen shows how many points are confirmed, unclear and missing. The plan's count out of 6 decisions is still in the API.
