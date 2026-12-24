import type { Finding } from "~/core/review/result.js";
import { readStateBlock } from "~/core/review/state.js";

import {
  type FakePullRequest,
  makePullRequest,
} from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved } from "./results.testUtils.js";
import { runPost, seen } from "./runPost.testUtils.js";

export const otherId = 700;
export const sameProblem =
  "**Potential issue:** a worker that restarts right after saving runs the step again and saves the same result twice.";

export function pullWithComment(
  change: Partial<FakePullRequest["threads"][number]> = {},
) {
  const pull = makePullRequest();
  pull.threads.push({
    body: sameProblem,
    file: "src/results.ts",
    id: otherId,
    isResolved: false,
    line: 39,
    login: "other-reviewer[bot]",
    replies: [],
    ...change,
  });
  return pull;
}

export const agreeing = (finding: Finding = twiceSaved): Finding => ({
  ...finding,
  sameAs: String(otherId),
});

export const post = (
  pull: FakePullRequest,
  findings: Finding[],
  options: Parameters<typeof runPost>[2] = {},
) => runPost(pull, makeResult({ findings }), { fix: false, ...options });

export const repliesIn = ({ threads }: FakePullRequest) =>
  (threads[0]?.replies ?? []).map(({ body }) => seen(body));

export const stateOf = ({ comments }: FakePullRequest) =>
  readStateBlock(comments[0]?.body ?? "");
