import { reviewPrepareMessages } from "~/core/messages/reviewPrepare.js";
import type { GitHubAnswer } from "~/shell/github/types.js";

/** Stops `prepare` with a message for the person who reads the workflow's log. */
export class PrepareFailure extends Error {}

/** `what` finishes the sentence "Couldn't … from GitHub". */
export function dataOf<Data>(answer: GitHubAnswer<Data>, what: string): Data {
  if (answer.type === "ok") return answer.data;
  throw new PrepareFailure(
    reviewPrepareMessages.githubFailed(what, answer.status, answer.message),
  );
}
