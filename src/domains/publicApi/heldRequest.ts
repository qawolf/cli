import { maxAgentWaitSeconds } from "@qawolf/api-contracts/v1";

import type { RequestOptions } from "~/shell/platform/createTrpcClient.js";

const answerMarginMs = 15_000;

// The platform holds a call that passes `waitSeconds` open that long, clamped
// to maxAgentWaitSeconds, so the client's default timeout would end it first.
// A held call gets the hold plus a margin for the answer, and is sent once: a
// retry after a full hold would make the caller wait all over again.
export function heldRequestOptions(input: unknown): RequestOptions | undefined {
  if (typeof input !== "object" || input === null) return undefined;
  const waitSeconds = "waitSeconds" in input ? input.waitSeconds : undefined;
  if (typeof waitSeconds !== "number" || waitSeconds <= 0) return undefined;
  const heldSeconds = Math.min(waitSeconds, maxAgentWaitSeconds);
  return {
    canRetry: () => false,
    timeoutMs: heldSeconds * 1_000 + answerMarginMs,
  };
}
