import type { components } from "./schema";

type Schemas = components["schemas"];
export type ParseRequest = Schemas["ParseRequest"];
export type ParseResponse = Schemas["ParseResponse"];
export type ReviewRequest = Schemas["ReviewRequest"];
export type ReviewResponse = Schemas["ReviewResponse"];
export type HealthResponse = Schemas["HealthResponse"];
export type Message = Schemas["Message"];
export type Decision = Schemas["Decision"];
export type Item = Schemas["Item"];
export type Unread = Schemas["Unread"];
export type Span = Schemas["Span"];
export type Question = Schemas["Question"];
export type Deliverable = Schemas["Deliverable"];
/** The last two are made here, when no readable answer came back. */
export type ErrorCode = Schemas["ErrorBody"]["code"] | "network" | "timeout";

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");
const TIMEOUT_MS = 90_000;

async function call<T>(path: string, body?: unknown): Promise<T> {
  try {
    const response = await fetch(BASE + path, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = await response.json();
    if (response.ok) return data as T;
    if (data?.error?.code) throw new ApiError(data.error.code, data.error.message);
    throw new ApiError("internal_error", "Something went wrong on our side. Try again.");
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "TimeoutError")
      throw new ApiError("timeout", "This is taking too long. Try again.");
    throw new ApiError("network", "Could not reach BriefReady. Check your connection and try again.");
  }
}

export const getHealth = () => call<HealthResponse>("/api/health");
export const parseChat = (body: ParseRequest) => call<ParseResponse>("/api/parse", body);
export const reviewChat = (body: ReviewRequest) => call<ReviewResponse>("/api/review", body);
