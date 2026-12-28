import type { ReviewRequest, ReviewResponse } from "./client";

/** Saved in this browser only. Nothing here is ever sent to the server except `request`. */
export const DRAFT_KEY = "briefready.draft.v1";

export interface Draft {
  version: 1;
  request: ReviewRequest;
  /** Exactly what the server returned. Never edit it: put changes in `edits`. */
  review: ReviewResponse | null;
  edits: Edits;
}

/** Every edit shows "Added by you". An edit never changes a status or the 6-decision count. */
export interface Edits {
  /** By item id: the user's replacement for `value`. */
  items: Record<string, string>;
  /** Lines the user added to the brief. Ids start with "user." */
  addedItems: { id: string; label: string; value: string }[];
  /** By deliverable id. */
  deliverables: Record<string, { text?: string; done?: boolean; removed?: boolean }>;
  addedDeliverables: { id: string; text: string; done: boolean }[];
  /** By question id: the user's wording for each language. */
  questions: Record<string, { en?: string; hinglish?: string }>;
}

export const emptyEdits = (): Edits => ({
  items: {},
  addedItems: [],
  deliverables: {},
  addedDeliverables: [],
  questions: {},
});
