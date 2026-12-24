import type { RawAnswer } from "./readAnswer.js";

export const rateLimitedStatus = 429;

const maxRetries = 3;
const firstWaitMs = 60_000;

export type WaitingTime = { leftMs: number };

export const makeWaitingTime = (): WaitingTime => ({ leftMs: 3 * 60_000 });

export type GitHubReply = { answer: RawAnswer; headers: Headers };

export function isRateLimited({ answer, headers }: GitHubReply): boolean {
  if (answer.type === "ok") return false;
  if (answer.status === rateLimitedStatus) return true;
  if (answer.status !== 200 && answer.status !== 403) return false;
  return headers.has("retry-after") || /rate limit/i.test(answer.message);
}

function requestedWaitMs(options: {
  headers: Headers;
  now: number;
  retries: number;
}): number {
  const { headers, now, retries } = options;
  const retryAfterMs = Number(headers.get("retry-after")) * 1000;
  if (retryAfterMs > 0) return retryAfterMs;
  const resetMs = Number(headers.get("x-ratelimit-reset")) * 1000;
  if (headers.get("x-ratelimit-remaining") === "0" && resetMs > 0)
    return Math.max(resetMs - now, 0) + 1000;
  return firstWaitMs * 2 ** retries;
}

export function chooseRateLimitWait(options: {
  headers: Headers;
  leftMs: number;
  now: number;
  retries: number;
}): number | undefined {
  if (options.retries >= maxRetries) return undefined;
  const waitMs = requestedWaitMs(options);
  return waitMs <= options.leftMs ? waitMs : undefined;
}
