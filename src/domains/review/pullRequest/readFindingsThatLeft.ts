import { posix } from "node:path";

import { z } from "zod";

import type { FindingState } from "~/core/review/state.js";
import type { GitHubAnswer } from "~/shell/github/types.js";

import type { PullRequestRef } from "./types.js";

const folderSchema = z
  .object({
    entries: z
      .array(z.object({ mode: z.number(), name: z.string(), oid: z.string() }))
      .nullish(),
  })
  .nullish();
const answerSchema = z.object({
  repository: z.record(z.string(), folderSchema),
});

function wasOnChangedLine({ commentId, status }: FindingState): boolean {
  const isUnsettled = status === "open" || status === "disputed";
  return isUnsettled && commentId !== undefined;
}

function folderOf(file: string): string {
  const folder = posix.dirname(file);
  return folder === "." ? "" : folder;
}

export async function readFindingsThatLeft(
  { github, repository }: Pick<PullRequestRef, "github" | "repository">,
  {
    findings,
    headSha,
    mergeBase,
  }: { findings: readonly FindingState[]; headSha: string; mergeBase: string },
): Promise<GitHubAnswer<FindingState[]>> {
  const candidates = findings.filter(wasOnChangedLine);
  if (candidates.length === 0) return { data: [], type: "ok" };
  const folders = [...new Set(candidates.map(({ file }) => folderOf(file)))];
  const trees = folders.flatMap((folder, index) => [
    { expression: `${mergeBase}:${folder}`, name: `before${String(index)}` },
    { expression: `${headSha}:${folder}`, name: `now${String(index)}` },
  ]);
  const declared = trees.map(({ name }) => `$${name}: String!`).join(", ");
  const selected = trees
    .map(
      ({ name }) =>
        `${name}: object(expression: $${name}) { ... on Tree { entries { mode name oid } } }`,
    )
    .join("\n    ");
  const query = `query ($owner: String!, $name: String!, ${declared}) {
  repository(owner: $owner, name: $name) {
    ${selected}
  }
}`;
  const [owner, name] = repository.split("/");
  const answer = await github.graphql(answerSchema, query, {
    name,
    owner,
    ...Object.fromEntries(trees.map((tree) => [tree.name, tree.expression])),
  });
  if (answer.type === "failed") return answer;

  const contents = answer.data.repository;
  const isUnchanged = ({ file }: FindingState) => {
    const index = String(folders.indexOf(folderOf(file)));
    const [before, now] = [`before${index}`, `now${index}`].map((tree) =>
      contents[tree]?.entries?.find(
        (entry) => entry.name === posix.basename(file),
      ),
    );
    return (
      now !== undefined && before?.oid === now.oid && before.mode === now.mode
    );
  };
  return { data: candidates.filter(isUnchanged), type: "ok" };
}
