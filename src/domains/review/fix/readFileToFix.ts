import { z } from "zod";

import type { GitHubClient } from "~/shell/github/types.js";

/** Git's mode for a normal file. A symlink or an executable can't be written back as it was. */
const normalFileMode = 0o100644;

const query = `query ($owner: String!, $name: String!, $commit: GitObjectID!, $path: String!) {
  repository(owner: $owner, name: $name) {
    object(oid: $commit) {
      ... on Commit {
        file(path: $path) {
          mode
          object { ... on Blob { isBinary isTruncated text } }
        }
      }
    }
  }
}`;

const answerSchema = z.object({
  repository: z.object({
    object: z
      .object({
        file: z
          .object({
            mode: z.number(),
            object: z
              .object({
                isBinary: z.boolean().nullish(),
                isTruncated: z.boolean().optional(),
                text: z.string().nullish(),
              })
              .nullish(),
          })
          .nullish(),
      })
      .nullish(),
  }),
});

export type FileToFix =
  | { content: string; type: "read" }
  | { reason: string; type: "not-fixable" };

export async function readFileToFix({
  commit,
  github,
  path,
  repository,
}: {
  commit: string;
  github: GitHubClient;
  path: string;
  /** `owner/name` */
  repository: string;
}): Promise<FileToFix> {
  const [owner, name] = repository.split("/");
  const answer = await github.graphql(answerSchema, query, {
    commit,
    name,
    owner,
    path,
  });
  if (answer.type === "failed")
    return {
      reason: `GitHub didn't give ${path}: ${answer.message}`,
      type: "not-fixable",
    };
  const file = answer.data.repository.object?.file;
  const blob = file?.object;
  if (!file || !blob)
    return { reason: `${path} isn't in the commit.`, type: "not-fixable" };
  if (file.mode !== normalFileMode)
    return { reason: `${path} isn't a normal file.`, type: "not-fixable" };
  if (blob.isBinary === true || typeof blob.text !== "string")
    return { reason: `${path} isn't text.`, type: "not-fixable" };
  if (blob.isTruncated === true)
    return { reason: `${path} is too large.`, type: "not-fixable" };
  return { content: blob.text, type: "read" };
}
