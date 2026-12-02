import { maxAgentWaitSeconds } from "@qawolf/api-contracts/v1";

import type { FlagSpec } from "~/core/publicApi/flagSpecs.js";
import type { RequestOptions } from "~/shell/platform/createTrpcClient.js";

const answerMarginMs = 15_000;

// A contract that takes `waitSeconds` may hold a call that omits it, and its
// default hold can change on the server without a CLI release, so such a call
// is timed as if held for as long as the server allows. That only lengthens
// the timeout of a call that is already slow.
function askedHoldSeconds(flags: FlagSpec[], input: unknown): number {
  const takesWait = flags.some(
    (flag) => flag.path.length === 1 && flag.path[0] === "waitSeconds",
  );
  if (!takesWait) return 0;
  const waitSeconds =
    typeof input === "object" && input !== null && "waitSeconds" in input
      ? input.waitSeconds
      : undefined;
  return typeof waitSeconds === "number" ? waitSeconds : maxAgentWaitSeconds;
}

// The platform holds a call open for its `waitSeconds`, clamped to
// maxAgentWaitSeconds, so the client's default timeout would end it first.
// A held call gets the hold plus a margin for the answer, and is not retried
// once it times out: a retry after a full hold would make the caller wait all
// over again. Other transient failures still retry, as for any read.
export function heldRequestOptions(
  flags: FlagSpec[],
  input: unknown,
): RequestOptions | undefined {
  const askedSeconds = askedHoldSeconds(flags, input);
  if (askedSeconds <= 0) return undefined;
  const heldSeconds = Math.min(askedSeconds, maxAgentWaitSeconds);
  return {
    canRetry: (error) => error.kind !== "timeout",
    timeoutMs: heldSeconds * 1_000 + answerMarginMs,
  };
}
