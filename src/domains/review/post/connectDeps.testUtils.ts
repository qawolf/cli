import { mock } from "bun:test";

import { connect } from "./fakePullRequest.testUtils.js";
import type { ReviewPostDeps } from "./index.js";
import { type FakePullRequest, repository } from "./pullRequest.testUtils.js";

export function connectDeps(
  pull: FakePullRequest,
  {
    event,
    withApp,
    withWorkflowToken = true,
  }: { event: string; withApp: boolean; withWorkflowToken?: boolean },
) {
  const workflow = connect(pull, "github-actions");
  const app = connect(pull, "qa-wolf");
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
    },
    fetch: mock((url: string) =>
      Promise.resolve(
        url.startsWith("https://actions.example")
          ? Response.json({ value: "identity-token" })
          : withApp
            ? Response.json({ expiresAt: "soon", token: "app-token" })
            : Response.json({ error: "not_installed" }, { status: 404 }),
      ),
    ),
    makeClient: (token) =>
      token === "app-token" ? app.client : workflow.client,
    writeLine: (line) => void lines.push(line),
  };
  return {
    deps,
    lines,
    writes: () => [...app.writes(), ...workflow.writes()],
  };
}
