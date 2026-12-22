import { z } from "zod";

import { parseCodeowners, rankOwners } from "~/core/review/codeowners.js";
import type { SummaryReviewer } from "~/core/review/render/summaryView.js";
import type { GitHubClient } from "~/shell/github/types.js";

import { required } from "./required.js";
import type { ReviewInputs } from "./types.js";

const contentSchema = z.object({ content: z.string() });
const commitsSchema = z.array(
  z.object({
    author: z.object({ login: z.string(), type: z.string() }).nullish(),
    commit: z.object({
      committer: z.object({ date: z.string() }).nullish(),
    }),
  }),
);

/** Where GitHub looks, in its order. */
const codeownersPaths = [".github/CODEOWNERS", "CODEOWNERS", "docs/CODEOWNERS"];
const maxPathsRead = 5;

type Where = { client: GitHubClient; repositoryPath: string };

export const isSameHandle = (a: string, b: string): boolean =>
  a.toLowerCase() === b.toLowerCase();

async function readCodeowners(
  { client, repositoryPath }: Where,
  ref: string,
): Promise<string> {
  for (const path of codeownersPaths) {
    const answer = await client.request(contentSchema, {
      path: `${repositoryPath}/contents/${path}`,
      query: { ref },
    });
    if (answer.type === "failed" && answer.status === 404) continue;
    const { content } = required(answer, "show the CODEOWNERS file");
    return Buffer.from(content, "base64").toString("utf8");
  }
  return "";
}

/** Where the history of a changed file is. A new file has none, so its folder's counts. */
function historyPaths({ changedFiles }: ReviewInputs): string[] {
  const paths = changedFiles.map(({ path, previousPath, status }) =>
    status === "added"
      ? path.split("/").slice(0, -1).join("/")
      : (previousPath ?? path),
  );
  return [...new Set(paths)]
    .filter((path) => path !== "")
    .slice(0, maxPathsRead);
}

async function findRecentPeople(
  { client, repositoryPath }: Where,
  inputs: ReviewInputs,
): Promise<string[]> {
  const latest = new Map<string, string>();
  for (const path of historyPaths(inputs)) {
    const commits = required(
      await client.request(commitsSchema, {
        path: `${repositoryPath}/commits`,
        query: { path, per_page: 20, sha: inputs.pullRequest.baseSha },
      }),
      "show who changed these files",
    );
    for (const { author, commit } of commits) {
      if (!author || author.type === "Bot") continue;
      const date = commit.committer?.date ?? "";
      if (date > (latest.get(author.login) ?? ""))
        latest.set(author.login, date);
    }
  }
  return [...latest]
    .toSorted(([, a], [, b]) => b.localeCompare(a))
    .map(([login]) => login);
}

/**
 * Who could review this, the best one first and never the author: the owners
 * the review named, then CODEOWNERS, then whoever changed the files last.
 */
export async function findOwners(
  where: Where,
  inputs: ReviewInputs,
  named: readonly string[],
  isEngaged: (handle: string) => boolean,
): Promise<SummaryReviewer[]> {
  const { authorLogin: author, baseSha } = inputs.pullRequest;
  const rules = parseCodeowners(await readCodeowners(where, baseSha));
  const codeowners = rankOwners(
    rules,
    inputs.changedFiles.map(({ path }) => path),
    isEngaged,
  );
  const recent = await findRecentPeople(where, inputs);
  const as = (reason: SummaryReviewer["reason"], handles: readonly string[]) =>
    handles.map((handle) => ({ handle, reason }));
  const all = [
    ...as("named", named),
    ...as("codeowner", codeowners),
    ...as("recent", recent),
  ];
  return all.filter(
    ({ handle }, index) =>
      !isSameHandle(handle, author) &&
      all.findIndex((one) => isSameHandle(one.handle, handle)) === index,
  );
}
