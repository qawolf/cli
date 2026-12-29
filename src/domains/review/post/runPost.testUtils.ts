import type { ReviewApp } from "~/core/review/names.js";
import type { AnswerResult, ReviewResult } from "~/core/review/result.js";
import { makeCtx } from "~/shell/commandContext.testUtils.js";

import { connectDeps } from "./connectDeps.testUtils.js";
import {
  type FakePullRequest,
  headSha,
  mergeBase as defaultMergeBase,
} from "./pullRequest.testUtils.js";
import { handleReviewPost } from "./index.js";

/** What starts the workflow by hand, or from the merge queue's own run of it. */
export const dispatchOf = (inputs: Record<string, string> = {}) => ({
  inputs: { "pull-request": "12", ...inputs },
});

/** Someone replies to the first finding. Answers what starts the run for it. */
export function replyTo(pull: FakePullRequest, body: string, login = "casey") {
  const [thread] = pull.threads;
  const id = 5000 + (thread?.replies.length ?? 0);
  thread?.replies.push({ body, id, login });
  return { payload: dispatchOf({ "comment-id": String(id) }) };
}

/** Someone ticks the box in the summary. */
export function tickFixAll(pull: FakePullRequest, login = "casey") {
  const [summary] = pull.comments;
  if (summary === undefined) throw new Error("There is no summary.");
  summary.body = summary.body.replace("- [ ]", "- [x]");
  const { body, id } = summary;
  return {
    event: "issue_comment",
    payload: {
      action: "edited",
      comment: { body, id, user: { login: "qa-wolf[bot]", type: "Bot" } },
      issue: { number: 12, pull_request: {} },
      sender: { login, type: "User" },
    },
  };
}

export function resolveThread(pull: FakePullRequest, index = 0) {
  const [summary] = pull.comments;
  const thread = pull.threads[index];
  if (summary === undefined || thread === undefined)
    throw new Error("There is no summary, or no such thread.");
  thread.isResolved = true;
  summary.body = summary.body.replace(
    "<!-- qawolf-code-review-waits-for-threads -->",
    `<!-- qawolf-code-review-waits-for-threads resolved:${thread.id} -->`,
  );
  const app = { login: summary.login, type: "Bot" };
  return {
    event: "issue_comment",
    payload: {
      action: "edited",
      comment: { body: summary.body, id: summary.id, user: app },
      issue: { number: 12, pull_request: {} },
      sender: app,
    },
    reviewed: "",
  };
}

/** Runs job 2 as GitHub would, and answers what it printed and what it wrote. */
export async function runPost(
  pull: FakePullRequest,
  result: AnswerResult | ReviewResult | string | undefined,
  options: {
    approver?: ReviewApp;
    appSlug?: ReviewApp;
    approve?: boolean;
    event?: string;
    fix?: boolean;
    isAppWokenByThreads?: boolean;
    isWorkflowWokenByThreads?: boolean;
    keyProblem?: string;
    mergeBase?: string;
    payload?: unknown;
    reviewed?: string;
    withApp?: boolean;
    withMergeToken?: boolean;
    withWorkflowToken?: boolean;
  } = {},
) {
  const {
    approve = true,
    event = "workflow_dispatch",
    fix = true,
    isWorkflowWokenByThreads = false,
    keyProblem = "",
    mergeBase = defaultMergeBase,
    reviewed = headSha,
    withApp = true,
    withMergeToken = false,
    withWorkflowToken = true,
  } = options;
  const ctx = makeCtx();
  await ctx.fs.writeFile(
    "/event.json",
    JSON.stringify(options.payload ?? dispatchOf()),
  );
  if (result !== undefined)
    await ctx.fs.writeFile(
      "/result.json",
      typeof result === "string" ? result : JSON.stringify(result),
    );
  const {
    deps,
    lines,
    writes: allWrites,
  } = connectDeps(pull, {
    approver: options.approver,
    appSlug: options.appSlug,
    event,
    isAppWokenByThreads: options.isAppWokenByThreads,
    withApp,
    withMergeToken,
    withWorkflowToken,
  });
  const answer = await handleReviewPost(
    ctx,
    {
      approve,
      fix,
      headSha: reviewed,
      keyProblem,
      mergeBase,
      resultFile: "/result.json",
      wakesOnResolvedThreads: isWorkflowWokenByThreads,
    },
    deps,
  );
  const writes = allWrites().filter(
    ({ body, path }) =>
      path !== "/graphql" || JSON.stringify(body).includes("mutation"),
  );
  return { answer, log: lines.join("\n"), writes };
}

/** A comment as a person sees it: no hidden text, no zero-width characters. */
export function seen(body: string | undefined): string {
  return (body ?? "")
    .replace(/<!--[\s\S]*?-->\n*/g, "")
    .replace(/\u200b/g, "")
    .trim();
}

export function checksOf({ checks }: FakePullRequest) {
  const newest = new Map(
    checks.map((check) => [`${check.app} ${check.commit}`, check]),
  );
  return [...newest.values()].map(({ app, body, commit }) => ({
    app,
    commit: commit.slice(0, 7),
    conclusion: body["conclusion"],
    title: (body["output"] as { title: string }).title,
  }));
}
