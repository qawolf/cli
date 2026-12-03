import type { RunnerApiContext } from "~/shell/commandContext.js";

import { readJournal } from "./readJournal.js";
import type { TargetedRunner } from "./resolveRunner.js";

/**
 * The whole message a runner answers with when it could not start the run a
 * snippet is evaluated in because nothing has given it a run to start from.
 * Matched whole, never as a substring, so a snippet's own error that merely
 * mentions it is still reported as the snippet's.
 */
const startRefusedMessage = /^(?:Error: )?inputValidationError\.?$/;

/**
 * Whether a snippet's error is the runner refusing to start a run because no
 * flow has run on it since it launched or relaunched.
 *
 * The error text alone cannot tell, because a snippet could throw the same
 * text. The runner's own history decides it: a flow run always leaves a
 * `run-status` entry, a snippet never does, and the journal starts empty with
 * each pod, so an empty `run-status` stream means no flow has run there. Any
 * other answer, including an unreachable runner, keeps the snippet's error as
 * it was.
 */
export async function snippetNeedsARun(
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
