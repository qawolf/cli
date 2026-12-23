import { posix } from "node:path";

import { type FakePullRequest, root } from "./pullRequest.testUtils.js";

type Commit = {
  input: {
    expectedHeadOid: string;
    fileChanges: { additions: { contents: string; path: string }[] };
    message: { body: string; headline: string };
  };
};

/** The files in the pull request's branch, and the commits a fix adds to it. */
export function answerCode(pull: FakePullRequest, body: unknown) {
  const { query, variables } = body as {
    query: string;
    variables: Commit & { path: string };
  };
  if (query.includes("isBinary")) {
    const text = pull.code[variables.path];
    const file =
      text === undefined
        ? undefined
        : { mode: 0o100644, object: { isBinary: false, text } };
    return { body: { data: { repository: { object: { file } } } } };
  }
  pull.onCommit();
  const { expectedHeadOid, fileChanges, message } = variables.input;
  const refusal = pull.refusesToCommit
    ? "Resource not accessible by integration"
    : expectedHeadOid === pull.head
      ? undefined
      : "Expected branch to point to another commit";
  if (refusal) return { body: { errors: [{ message: refusal }] } };
  const files = Object.fromEntries(
    fileChanges.additions.map(({ contents, path }) => [
      path,
      Buffer.from(contents, "base64").toString("utf8"),
    ]),
  );
  pull.commits.push({ files, message });
  pull.code = { ...pull.code, ...files };
  pull.head = `f1${pull.commits.length}`.padEnd(40, "0");
  return {
    body: { data: { createCommitOnBranch: { commit: { oid: pull.head } } } },
  };
}

export function answerFolders(
  { unchangedFiles }: FakePullRequest,
  variables: Record<string, unknown>,
) {
  const folders = Object.entries(variables).map(([name, expression]) => {
    const [, folder] = String(expression).split(":");
    const entries = unchangedFiles
      .filter((file) => posix.dirname(file) === folder)
      .map((file) => ({
        mode: 0o100644,
        name: posix.basename(file),
        oid: file,
      }));
    return [name, { entries }] as const;
  });
  return {
    body: { data: { repository: Object.fromEntries(folders) } },
  };
}

export function answerCompare(
  pull: FakePullRequest,
  on: (route: string, run: () => { body: unknown }) => void,
): void {
  on(`GET ${root}/compare/base...${pull.head}`, () => ({
    body: { merge_base_commit: { sha: pull.mergeBase } },
  }));
}

/** Starting the workflow by hand. */
export function answerStart(
  pull: FakePullRequest,
  on: (
    route: string,
    run: (body: Record<string, unknown>) => { body?: unknown; status?: number },
  ) => void,
): void {
  on(`GET ${root}`, () => ({ body: { default_branch: "main" } }));
  on(
    `POST ${root}/actions/workflows/qawolf-code-review.yml/dispatches`,
    ({ inputs, ref }) => {
      if (pull.refusesToStart || ref !== "main")
        return {
          body: { message: "Resource not accessible by integration" },
          status: 403,
        };
      pull.started.push(inputs as Record<string, string>);
      return { status: 204 };
    },
  );
}
