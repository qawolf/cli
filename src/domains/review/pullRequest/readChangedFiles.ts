import { z } from "zod";

import type { ChangedFile } from "~/core/review/changedFile.js";
import type { Comparison } from "~/core/review/secondLook.js";
import type { GitHubAnswer } from "~/shell/github/types.js";

import type { PullRequestRef } from "./types.js";

/** GitHub lists no more files than this, and doesn't say when it stops. */
const maxListedFiles = 3000;

const fileSchema = z.object({
  additions: z.number(),
  deletions: z.number(),
  filename: z.string(),
  patch: z.string().optional(),
  previous_filename: z.string().optional(),
  status: z.string(),
});

function toChangedFile(file: z.infer<typeof fileSchema>): ChangedFile {
  return {
    additions: file.additions,
    deletions: file.deletions,
    path: file.filename,
    status: file.status,
    ...(file.patch === undefined ? {} : { patch: file.patch }),
    ...(file.previous_filename === undefined
      ? {}
      : { previousPath: file.previous_filename }),
  };
}

/** When `isCut` is true, files are missing: never decide that nothing in the change is risky. */
export async function readChangedFiles({
  github,
  number,
  repository,
}: PullRequestRef): Promise<
  GitHubAnswer<{ files: ChangedFile[]; isCut: boolean }>
> {
  const answer = await github.list(fileSchema, {
    path: `/repos/${repository}/pulls/${String(number)}/files`,
  });
  if (answer.type === "failed") return answer;
  return {
    data: {
      files: answer.data.map(toChangedFile),
      isCut: answer.data.length >= maxListedFiles,
    },
    type: "ok",
  };
}

const comparisonSchema = z.object({
  files: z.array(fileSchema).optional(),
  status: z.string(),
});

/** What the commits after `from`, up to `to`, changed. */
export async function compareCommits({
  from,
  github,
  repository,
  to,
}: Pick<PullRequestRef, "github" | "repository"> & {
  from: string;
  to: string;
}): Promise<GitHubAnswer<Comparison>> {
  const answer = await github.request(comparisonSchema, {
    path: `/repos/${repository}/compare/${encodeURIComponent(from)}...${encodeURIComponent(to)}`,
  });
  if (answer.type === "failed") return answer;
  return {
    data: {
      files: (answer.data.files ?? []).map(toChangedFile),
      status: answer.data.status,
    },
    type: "ok",
  };
}
