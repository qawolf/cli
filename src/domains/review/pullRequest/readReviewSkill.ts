import { posix } from "node:path";

import { z } from "zod";

import { reviewSkillPath } from "~/core/review/names.js";
import type { GitHubAnswer, GitHubClient } from "~/shell/github/types.js";

const linkMode = 0o120000;
/** More than anyone uses. Links that go in a circle stop here. */
export const maxLinks = 5;

const objectSchema = z
  .object({
    entries: z
      .array(z.object({ mode: z.number(), name: z.string() }))
      .optional(),
    text: z.string().nullish(),
  })
  .nullish();
const answerSchema = z.object({
  repository: z.record(z.string(), objectSchema),
});

export type ReviewSkill = {
  /** Links on the way to it. Changing one changes which file is read. */
  links: string[];
  /** Where the file really is. GitHub neither reads nor writes through a link. */
  path: string;
  text: string;
};

/** The path and every folder above it, outermost first. */
function partsOf(path: string): string[] {
  const names = path.split("/");
  return names.map((_, index) => names.slice(0, index + 1).join("/"));
}

/**
 * The team's review skill in one commit, the default branch's latest unless
 * `commit` says otherwise. Teams often keep their skills in one folder and link
 * it into each agent's, so this follows links as git's checkout would.
 * Undefined when there is none.
 */
export async function readReviewSkill({
  commit = "HEAD",
  github,
  repository,
}: {
  commit?: string;
  github: GitHubClient;
  /** `owner/name` */
  repository: string;
}): Promise<GitHubAnswer<ReviewSkill | undefined>> {
  const [owner, name] = repository.split("/");
  const none = { data: undefined, type: "ok" } as const;
  const links: string[] = [];
  let path = reviewSkillPath;
  while (links.length <= maxLinks) {
    const parts = partsOf(path);
    const query = `query ($owner: String!, $name: String!, $folder: String!, ${parts.map((_, index) => `$part${String(index)}: String!`).join(", ")}) {
      repository(owner: $owner, name: $name) {
        folder: object(expression: $folder) { ... on Tree { entries { mode name } } }
        ${parts.map((_, index) => `part${String(index)}: object(expression: $part${String(index)}) { ... on Blob { text } }`).join("\n        ")}
      }
    }`;
    const answer = await github.graphql(answerSchema, query, {
      folder: `${commit}:${parts.at(-2) ?? ""}`,
      name,
      owner,
      ...Object.fromEntries(
        parts.map((part, index) => [
          `part${String(index)}`,
          `${commit}:${part}`,
        ]),
      ),
    });
    if (answer.type === "failed") return answer;
    const found = answer.data.repository;
    const isLink = found["folder"]?.entries?.some(
      (entry) => entry.name === posix.basename(path) && entry.mode === linkMode,
    );
    // Only a link has text where a folder should be.
    const link = parts.findIndex(
      (part, index) =>
        typeof found[`part${String(index)}`]?.text === "string" &&
        (part !== path || isLink),
    );
    const text =
      found[`part${String(link === -1 ? parts.length - 1 : link)}`]?.text;
    if (typeof text !== "string") return none;
    if (link === -1) return { data: { links, path, text }, type: "ok" };

    const from = parts[link] ?? path;
    const target = posix.join(posix.dirname(from), text);
    // One that leaves the repository leads nowhere in a checkout on GitHub.
    if (text.startsWith("/") || target.startsWith("..")) return none;
    links.push(from);
    path = posix.join(target, path.slice(from.length));
  }
  return none;
}
