import { formatSeconds } from "~/core/formatSeconds.js";

// Why a PUT to a signed storage URL failed, for `build upload` and
// `file upload`.
export const storageMessages = {
  refused: (status: number, reason: string | undefined) =>
    `storage refused it (HTTP ${status}${reason === undefined ? "" : `: ${reason}`})`,
  timedOut: (timeoutMs: number) =>
    `it did not finish within ${formatSeconds(timeoutMs)}`,
  unreachable: (cause: string | undefined) =>
    `could not reach storage${cause === undefined ? "" : ` (${cause})`}`,
};
