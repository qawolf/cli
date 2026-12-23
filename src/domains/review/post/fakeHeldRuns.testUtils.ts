import { type FakePullRequest, root } from "./pullRequest.testUtils.js";

export function answerHeldRuns(
  pull: FakePullRequest,
  on: (
    route: string,
    run: (
      body: Record<string, unknown>,
      query: Record<string, string>,
    ) => { body?: unknown; status?: number },
  ) => void,
): void {
  on(`GET ${root}/actions/runs`, (_, { head_sha: commit, status }) => ({
    body: {
      workflow_runs: pull.held
        .filter((run) => status === "action_required" && run.commit === commit)
        .map(({ actor, id }) => ({ actor: { login: actor }, id })),
    },
  }));
  on(`GET ${root}/actions/runs/77/jobs`, () =>
    pull.jobStarts.length === 0
      ? { body: { message: "Not Found" }, status: 404 }
      : { body: { jobs: pull.jobStarts.map((at) => ({ started_at: at })) } },
  );
  for (const { id } of pull.held)
    on(`POST ${root}/actions/runs/${id}/approve`, () => {
      if (pull.refusesRelease)
        return {
          body: { message: "Resource not accessible by integration" },
          status: 403,
        };
      pull.released.push(id);
      return { status: 201 };
    });
}
