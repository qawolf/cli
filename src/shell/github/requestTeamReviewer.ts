import { z } from "zod";

import { isTimeoutError } from "~/core/errors.js";

import { requestActionsIdentity } from "./requestActionsIdentity.js";

export type TeamReviewerAnswer =
  | { type: "ok" }
  | { type: "unsupported" }
  | { message: string; status: number; type: "error" };

const okBodySchema = z.object({ requested: z.literal(true) });
const errorBodySchema = z.object({
  error: z.string().optional(),
  message: z.string().optional(),
});

function reasonOf(status: number): string {
  if (status === 429)
    return "QA Wolf is getting too many requests from this repository.";
  if (status === 401 || status === 403)
    return `QA Wolf refused this workflow run (HTTP ${status}).`;
  return `QA Wolf could not request the team reviewer (HTTP ${status}).`;
}

async function readErrorBody(
  response: Response,
): Promise<{ error?: string | undefined; message?: string | undefined }> {
  try {
    const parsed = errorBodySchema.safeParse(await response.json());
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

export async function requestTeamReviewer({
  apexUrl,
  env,
  fetch,
  mask,
  pullNumber,
  team,
  timeoutMs = 10_000,
}: {
  apexUrl: string;
  env: Record<string, string | undefined>;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  mask: (secret: string) => void;
  pullNumber: number;
  team: string;
  timeoutMs?: number;
}): Promise<TeamReviewerAnswer> {
  const signal = AbortSignal.timeout(timeoutMs);
  const identityAnswer = await requestActionsIdentity({
    env,
    fetch,
    mask,
    signal,
  });
  if (identityAnswer.type === "unavailable") return { type: "unsupported" };

  try {
    const answer = await fetch(
      `${apexUrl}/api/v1/code-review/team-reviewer?accepts=qa-wolf-code`,
      {
        body: JSON.stringify({ pullNumber, team }),
        headers: {
          Authorization: `Bearer ${identityAnswer.identity}`,
          "Content-Type": "application/json",
        },
        method: "POST",
        signal,
      },
    );
    if (answer.status === 200) {
      okBodySchema.parse(await answer.json());
      return { type: "ok" };
    }
    if (answer.status === 405) return { type: "unsupported" };
    const body = await readErrorBody(answer);
    if (
      answer.status === 404 &&
      body.error !== "not_installed" &&
      body.error !== "github_refused"
    )
      return { type: "unsupported" };
    return {
      message: body.message ?? reasonOf(answer.status),
      status: answer.status,
      type: "error",
    };
  } catch (error) {
    if (isTimeoutError(error)) {
      return {
        message: "QA Wolf did not answer in time.",
        status: 0,
        type: "error",
      };
    }
    return {
      message:
        error instanceof z.ZodError || error instanceof SyntaxError
          ? "QA Wolf answered something unexpected."
          : "QA Wolf could not be reached.",
      status: 0,
      type: "error",
    };
  }
}
