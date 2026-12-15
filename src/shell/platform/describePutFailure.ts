import { describeFetchCause } from "~/core/fetchCause.js";
import { storageMessages } from "~/core/messages/index.js";

import type { WireError } from "./createTrpcClient.js";

const storageReasonMaxLength = 200;

// GCS and S3 answer with XML that names the cause, such as ExpiredToken or
// SignatureDoesNotMatch.
function storageReason(body: string): string | undefined {
  const code = /<Code>([^<]+)<\/Code>/.exec(body)?.[1];
  const message = /<Message>([^<]+)<\/Message>/.exec(body)?.[1];
  const reason =
    code === undefined
      ? body.replace(/\s+/g, " ").trim()
      : [code, message].filter((part) => part !== undefined).join(": ");
  if (reason.length === 0) return undefined;
  return reason.length > storageReasonMaxLength
    ? `${reason.slice(0, storageReasonMaxLength)}…`
    : reason;
}

/** Says why a PUT to a signed storage URL failed. */
export function describePutFailure(error: WireError): string {
  if (error.kind === "http")
    return storageMessages.refused(error.status, storageReason(error.body));
  if (error.kind === "timeout")
    return storageMessages.timedOut(error.timeoutMs);
  return storageMessages.unreachable(
    error.kind === "network" ? describeFetchCause(error.cause) : undefined,
  );
}
