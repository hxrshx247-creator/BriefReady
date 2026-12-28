import type { ReviewRequest, ReviewResponse } from "../api/client";
import saved from "./sampleReview.json";

/** The sample chat, and the server's own answer to it for when the server cannot be reached.
 *  backend/save_sample.py renews the answer, and a backend test fails when it is out of date. */
export const SAMPLE = saved as { request: ReviewRequest; review: ReviewResponse; reply: string; replied: ReviewResponse };

/** The saved answer to this exact request, or null when it is not the sample. */
export function savedAnswer({ text, clientSpeaker, replies = [] }: ReviewRequest): ReviewResponse | null {
  if (text !== SAMPLE.request.text || clientSpeaker !== SAMPLE.request.clientSpeaker || replies === null) return null;
  if (!replies.length) return SAMPLE.review;
  return replies.length === 1 && replies[0].trim() === SAMPLE.reply ? SAMPLE.replied : null;
}

export const SAMPLES = [
  { name: "Ravi Sweets chat", text: SAMPLE.request.text },
  {
    name: "One vague line",
    text: "Build a modern website for my bakery quickly. Something simple, like Zomato.",
  },
];
