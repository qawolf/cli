import { z } from "zod";

import { isTimeoutError } from "~/core/errors.js";
import { type ReviewApp, reviewApps } from "~/core/review/names.js";

import { requestActionsIdentity } from "./requestActionsIdentity.js";

export type AppTokenAnswer =
  | {
      app: ReviewApp;
      approver?: { app: ReviewApp; token: string } | undefined;
      expiresAt: string;
      token: string;
      type: "app";
      wakesOnResolvedThreads: boolean;
    }
  /** `reason` is one plain sentence for the log. It never holds a token. */
  | { reason: string; type: "unavailable" };

const secret = z.string().regex(/^\S+$/);
const tokenSchema = z.object({
  app: z.enum(reviewApps).default("qa-wolf"),
  approver: z.object({ app: z.enum(reviewApps), token: secret }).optional(),
  expiresAt: z.string(),
  token: secret,
  wakesOnResolvedThreads: z.boolean().default(false),
});

function reasonOf(status: number): string {
  if (status === 404)
    return "Neither the QA Wolf app nor the QA Wolf Code app is installed on this repository.";
  if (status === 429)
    return "QA Wolf is getting too many requests from this repository.";
  return status === 401 || status === 403
    ? `QA Wolf refused this workflow run (HTTP ${status}).`
    : `QA Wolf could not give a token (HTTP ${status}).`;
}

/** Trades the run's proof of who it is for a token of the app that the repository has. */
export async function requestAppToken({
  apexUrl,
  env,
  fetch,
  mask,
  timeoutMs = 10_000,
}: {
  apexUrl: string;
  env: Record<string, string | undefined>;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  /** Called with each secret before anything else sees it. */
  mask: (secret: string) => void;
  timeoutMs?: number;
}): Promise<AppTokenAnswer> {
  const unavailable = (reason: string): AppTokenAnswer => ({
    reason,
    type: "unavailable",
  });
  const signal = AbortSignal.timeout(timeoutMs);
  const identityAnswer = await requestActionsIdentity({
    env,
    fetch,
    mask,
    signal,
  });
  if (identityAnswer.type === "unavailable") return identityAnswer;

  try {
    const answer = await fetch(
      `${apexUrl}/api/v1/code-review/token?accepts=qa-wolf-code`,
      {
        headers: { Authorization: `Bearer ${identityAnswer.identity}` },
        method: "POST",
        signal,
      },
    );
    if (answer.status !== 200) return unavailable(reasonOf(answer.status));
    const { app, approver, expiresAt, token, wakesOnResolvedThreads } =
      tokenSchema.parse(await answer.json());
    mask(token);
    if (approver !== undefined && approver.token !== token)
      mask(approver.token);
    return {
      app,
      approver,
      expiresAt,
      token,
      type: "app",
      wakesOnResolvedThreads,
    };
  } catch (error) {
    if (isTimeoutError(error))
      return unavailable("QA Wolf did not answer in time.");
    return unavailable(
      error instanceof z.ZodError || error instanceof SyntaxError
        ? "QA Wolf answered something unexpected."
        : "QA Wolf could not be reached.",
    );
  }
}
