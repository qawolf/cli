import type { Finding } from "~/core/review/result.js";

import { makePullRequest } from "./pullRequest.testUtils.js";
import { slowResult, weakTest } from "./results.testUtils.js";
import { runPost, seen } from "./runPost.testUtils.js";

export type RunOptions = Parameters<typeof runPost>[2];

export const woken: RunOptions = {
  isAppWokenByThreads: true,
  isWorkflowWokenByThreads: true,
};
export const unclearName: Finding = {
  ...weakTest,
  line: 39,
  title: "The name hides that it saves",
  why: "A reader expects it to only read.",
};

export function ownedPullRequest() {
  const pull = makePullRequest();
  pull.codeowners = "* @runs-owner";
  return pull;
}

export async function reviewedWith(
  findings: Finding[],
  options: RunOptions = woken,
  pull = ownedPullRequest(),
) {
  await runPost(pull, { ...slowResult, findings }, options);
  return pull;
}

export const headingOf = (pull: ReturnType<typeof makePullRequest>) =>
  seen(pull.comments[0]?.body).split("\n")[0];
