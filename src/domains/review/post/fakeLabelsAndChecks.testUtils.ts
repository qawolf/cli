import { type FakePullRequest, root } from "./pullRequest.testUtils.js";

type Body = Record<string, unknown> & { labels?: string[] };

export function answerLabelsAndChecks(
  pull: FakePullRequest,
  on: (
    route: string,
    run: (body: Body) => { body?: unknown; status?: number },
  ) => void,
  { actor, nextId }: { actor: string; nextId: () => number },
): void {
  on(`POST ${root}/labels`, ({ name }) => {
    pull.repositoryLabels.push(String(name));
    return { body: { name }, status: 201 };
  });
  on(`POST ${root}/issues/12/labels`, ({ labels = [] }) => {
    pull.labels.push(...labels);
    return { body: [] };
  });
  for (const name of ["fast lane", "slow lane"])
    on(`DELETE ${root}/issues/12/labels/${encodeURIComponent(name)}`, () => {
      pull.labels = pull.labels.filter((label) => label !== name);
      return { body: [] };
    });
  const allowChanges = (check: FakePullRequest["checks"][number]) =>
    on(`PATCH ${root}/check-runs/${check.id}`, (body) => {
      check.body = { ...check.body, ...body };
      return {};
    });
  pull.checks.forEach(allowChanges);
  on(`POST ${root}/check-runs`, (body) => {
    const commit = String(body["head_sha"]);
    const check = { app: actor, body, commit, id: nextId() };
    pull.checks.push(check);
    allowChanges(check);
    return { status: 201 };
  });
}
