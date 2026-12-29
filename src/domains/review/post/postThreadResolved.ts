import { readMergeBase } from "~/domains/review/pullRequest/readMergeBase.js";
import { readPullRequest } from "~/domains/review/pullRequest/readPullRequest.js";

import type { RunInput } from "./openRun.js";
import { required } from "./required.js";
import { runAnswer } from "./runAnswer.js";

export async function postThreadResolved(
  input: RunInput,
  pullRequest: number,
): Promise<string> {
  const { posting, workflow } = input.clients;
  const { repository } = input.run;
  const found = required(
    await readPullRequest({ github: posting, number: pullRequest, repository }),
    "show the pull request",
  );
  const mergeBase = required(
    await readMergeBase({ github: workflow ?? posting, repository }, found),
    "compare the branches",
  );
  return runAnswer({
    ...input,
    options: { ...input.options, headSha: found.headSha, mergeBase },
    task: { pullRequest, type: "thread-resolved" },
  });
}
