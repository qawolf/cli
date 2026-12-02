import { maxAgentWaitSeconds } from "@qawolf/api-contracts/v1";

import type { RequestOptions } from "~/shell/platform/createTrpcClient.js";

const answerMarginMs = 15_000;

// The hold the platform grants a call that omits `waitSeconds`, by contract
// name; any other contract answers such a call at once. The contracts state
// these defaults only in their descriptions, so they are mirrored here.
const defaultHoldSeconds: Readonly<Record<string, number>> = {
  "activity.wait": maxAgentWaitSeconds,
};

function askedHoldSeconds(contractName: string, input: unknown): number {
  const waitSeconds =
    typeof input === "object" && input !== null && "waitSeconds" in input
      ? input.waitSeconds
      : undefined;
  if (typeof waitSeconds === "number") return waitSeconds;
  return defaultHoldSeconds[contractName] ?? 0;
}

// The platform holds a call open for its `waitSeconds`, clamped to
// maxAgentWaitSeconds, so the client's default timeout would end it first.
// A held call gets the hold plus a margin for the answer, and is not retried
// once it times out: a retry after a full hold would make the caller wait all
// over again. Other transient failures still retry, as for any read.
export function heldRequestOptions(
  contractName: string,
  input: unknown,
): RequestOptions | undefined {
  const askedSeconds = askedHoldSeconds(contractName, input);
  if (askedSeconds <= 0) return undefined;
  const heldSeconds = Math.min(askedSeconds, maxAgentWaitSeconds);
  return {
    canRetry: (error) => error.kind !== "timeout",
    timeoutMs: heldSeconds * 1_000 + answerMarginMs,
  };
}
