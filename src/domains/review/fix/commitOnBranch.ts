import { Buffer } from "node:buffer";
import { z } from "zod";

import type { GitHubClient } from "~/shell/github/types.js";

const mutation = `mutation ($input: CreateCommitOnBranchInput!) {
  createCommitOnBranch(input: $input) { commit { oid } }
}`;

const answerSchema = z.object({
  createCommitOnBranch: z.object({ commit: z.object({ oid: z.string() }) }),
});

export type CommitOutcome =
  | { commit: string; type: "committed" }
  | { reason: string; type: "failed" };

/**
 * One commit for all files. GitHub refuses it when the branch is no longer at
 * `expectedHead`, so it never lands on top of something the author just pushed.
 */
export async function commitOnBranch({
  branch,
  expectedHead,
  files,
  github,
  message,
  repository,
}: {
  branch: string;
  expectedHead: string;
  files: readonly { content: string; path: string }[];
  /** The client with the workflow's own token. The QA Wolf app can't write code. */
  github: GitHubClient;
  message: { body: string; headline: string };
  repository: string;
}): Promise<CommitOutcome> {
  const answer = await github.graphql(answerSchema, mutation, {
    input: {
      branch: { branchName: branch, repositoryNameWithOwner: repository },
      expectedHeadOid: expectedHead,
      fileChanges: {
        additions: files.map(({ content, path }) => ({
          contents: Buffer.from(content, "utf8").toString("base64"),
          path,
        })),
      },
      message,
    },
  });
  return answer.type === "ok"
    ? {
        commit: answer.data.createCommitOnBranch.commit.oid,
        type: "committed",
      }
    : { reason: answer.message, type: "failed" };
}
