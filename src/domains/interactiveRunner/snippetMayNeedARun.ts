import type { RunnerApiContext } from "~/shell/commandContext.js";

import { readJournal } from "./readJournal.js";
import type { TargetedRunner } from "./resolveRunner.js";

/**
 * The whole message a runner answers with when it could not start the run a
 * snippet is evaluated in because nothing has given it a run to start from.
 * Matched whole, never as a substring, so a snippet's own error that merely
 * mentions it gets no hint.
 */
const startRefusedMessage = /^(?:Error: )?inputValidationError\.?$/;

/**
 * Whether a snippet's error may be the runner refusing to start a run because
 * no flow has run on it since it launched or relaunched.
 *
 * Neither the error text nor the runner's history settles it. A snippet could
 * throw the same text, and a runner whose screen started before any flow ran
 * can evaluate snippets while its `run-status` stream is still empty. So this
 * only decides whether to add a hint, never whether to replace the snippet's
 * error: the bare message, on a runner with no flow run in its history. Any
 * other answer, including an unreachable runner, gets no hint.
 */
export async function snippetMayNeedARun(
  ctx: RunnerApiContext,
  runner: TargetedRunner,
  errorMessage: string | undefined,
): Promise<boolean> {
  if (errorMessage === undefined || !startRefusedMessage.test(errorMessage)) {
    return false;
  }
  const window = await readJournal(ctx, runner, {
    stream: "run-status",
    tail: 1,
  });
  return window.type === "read" && window.value.entries.length === 0;
}
