import { posix } from "node:path";

import type { FakePullRequest } from "./pullRequest.testUtils.js";

export function answerAutoMerge(
  pull: FakePullRequest,
  body: unknown,
  actor: string,
) {
  const { query, variables } = body as {
    query: string;
    variables: Record<string, unknown>;
  };
  if (query.includes("AutoMerge(")) {
    const isOn = query.includes("enablePullRequestAutoMerge");
    pull.autoMergeBy = isOn ? actor : "";
    const pullRequest = { autoMergeRequest: { enabledBy: { login: actor } } };
    const enablePullRequestAutoMerge = isOn ? { pullRequest } : undefined;
    return { body: { data: { enablePullRequestAutoMerge } } };
  }
  if (query.includes("autoMergeAllowed")) {
    const enabledBy = { login: pull.autoMergeBy };
    const repository = {
      autoMergeAllowed: pull.allowsAutoMerge,
      pullRequest: {
        autoMergeRequest: pull.autoMergeBy ? { enabledBy } : undefined,
        id: "PR12",
        reviewDecision: pull.requiresReview ? "REVIEW_REQUIRED" : undefined,
      },
      viewerDefaultMergeMethod: "SQUASH",
    };
    return { body: { data: { repository } } };
  }
  if (query.includes("$workflows")) {
    const folder = String(variables["workflows"]).replace(/^[^:]*:/, "");
    const entries = Object.entries(pull.tree)
      .filter(([path]) => posix.dirname(path) === folder)
      .map(([path, text]) => ({
        name: posix.basename(path),
        object: { text },
      }));
    return { body: { data: { repository: { workflows: { entries } } } } };
  }
  return undefined;
}
