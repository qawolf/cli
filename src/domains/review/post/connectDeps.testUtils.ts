import { mock } from "bun:test";

import type { ReviewApp } from "~/core/review/names.js";
import { makeWaitingTime } from "~/shell/github/rateLimit.js";

import { connect } from "./fakePullRequest.testUtils.js";
import type { ReviewPostDeps } from "./index.js";
import { type FakePullRequest, repository } from "./pullRequest.testUtils.js";

export function connectDeps(
  pull: FakePullRequest,
  {
    approver,
    appSlug = "qa-wolf",
    event,
    isAppWokenByThreads = false,
    withApp,
    withMergeToken = false,
    withWorkflowToken = true,
  }: {
    approver?: ReviewApp | undefined;
    appSlug?: ReviewApp | undefined;
    event: string;
    isAppWokenByThreads?: boolean | undefined;
    withApp: boolean;
    withMergeToken?: boolean;
    withWorkflowToken?: boolean;
  },
) {
  const waitingTime = makeWaitingTime();
  const workflow = connect(pull, "github-actions", waitingTime);
  const app = connect(pull, appSlug, waitingTime);
  const approving = connect(pull, approver ?? appSlug, waitingTime);
  const merge = connect(pull, "merge-robot", waitingTime);
  const lines: string[] = [];
  const deps: ReviewPostDeps = {
    env: {
      ACTIONS_ID_TOKEN_REQUEST_TOKEN: "request-token",
      ACTIONS_ID_TOKEN_REQUEST_URL: "https://actions.example/token?v=1",
      GH_TOKEN: withWorkflowToken ? "workflow-token" : "",
      GITHUB_EVENT_NAME: event,
      GITHUB_EVENT_PATH: "/event.json",
      GITHUB_REPOSITORY: repository,
      GITHUB_RUN_ID: "77",
      QAWOLF_MERGE_TOKEN: withMergeToken ? "merge-token" : "",
    },
    fetch: mock((url: string) =>
      Promise.resolve(
        url.startsWith("https://actions.example")
          ? Response.json({ value: "identity-token" })
          : withApp
            ? Response.json({
                app: appSlug,
                ...(approver && {
                  approver: { app: approver, token: "approver-token" },
                }),
                expiresAt: "soon",
                token: "app-token",
                ...(isAppWokenByThreads && { wakesOnResolvedThreads: true }),
              })
            : Response.json({ error: "not_installed" }, { status: 404 }),
      ),
    ),
    makeClient: (token) =>
      ({
        "app-token": app,
        "approver-token": approving,
        "merge-token": merge,
      })[token]?.client ?? workflow.client,
    waitingTime,
    writeLine: (line) => void lines.push(line),
  };
  return {
    deps,
    lines,
    writes: () =>
      [app, approving, merge, workflow].flatMap((one) => one.writes()),
  };
}
