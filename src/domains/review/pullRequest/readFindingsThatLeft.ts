import { z } from "zod";

import type { FindingState } from "~/core/review/state.js";
import type { GitHubAnswer } from "~/shell/github/types.js";

import type { PullRequestRef } from "./types.js";

const answerSchema = z.object({
  repository: z.record(z.string(), z.object({ oid: z.string() }).nullish()),
});

function wasOnChangedLine({ commentId, status }: FindingState): boolean {
  const isUnsettled = status === "open" || status === "disputed";
  return isUnsettled && commentId !== undefined;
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
  const files = [...new Set(candidates.map(({ file }) => file))];
  const objects = files.flatMap((file, index) => [
    { expression: `${mergeBase}:${file}`, name: `base${String(index)}` },
    { expression: `${headSha}:${file}`, name: `head${String(index)}` },
  ]);
  const declared = objects.map(({ name }) => `$${name}: String!`).join(", ");
  const selected = objects
    .map(({ name }) => `${name}: object(expression: $${name}) { oid }`)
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
    ...Object.fromEntries(
      objects.map((object) => [object.name, object.expression]),
    ),
  });
  if (answer.type === "failed") return answer;
  const contents = answer.data.repository;
  const sameFiles = new Set(
    files.filter((_, index) => {
      const atHead = contents[`head${String(index)}`]?.oid;
      return (
        atHead !== undefined && atHead === contents[`base${String(index)}`]?.oid
      );
    }),
  );
  return {
    data: candidates.filter(({ file }) => sameFiles.has(file)),
    type: "ok",
  };
}
