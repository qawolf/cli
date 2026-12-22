import { join } from "node:path";

import type { ChangedFile } from "~/core/review/changedFile.js";
import {
  type PullRequestText,
  renderChangedFiles,
  renderDiff,
  renderPullRequest,
} from "~/core/review/prompt/dataFiles.js";
import type { PromptFiles } from "~/core/review/prompt/types.js";
import type { PullRequest } from "~/domains/review/pullRequest/types.js";
import type { Fs } from "~/shell/fs.js";

/** The words the author wrote, in the shape the prompt's data file takes. */
export function textOf(pullRequest: PullRequest): PullRequestText {
  return {
    author: pullRequest.authorLogin,
    baseBranch: pullRequest.baseRef,
    body: pullRequest.body,
    headBranch: pullRequest.headRef,
    title: pullRequest.title,
  };
}

/** Writes what the prompt points to, each in a file of its own next to it. */
export async function writeChange({
  codeFolder,
  files,
  folder,
  fs,
  isCut,
  text,
}: {
  codeFolder: string | undefined;
  files: readonly ChangedFile[];
  folder: string;
  fs: Fs;
  isCut: boolean;
  text: PullRequestText;
}): Promise<PromptFiles> {
  const changedFiles = join(folder, "changed-files.md");
  const pullRequest = join(folder, "pull-request.md");
  await fs.writeFile(changedFiles, renderChangedFiles(files, { isCut }));
  await fs.writeFile(pullRequest, renderPullRequest(text));
  const diffText = renderDiff(files);
  const diff = diffText === undefined ? undefined : join(folder, "diff.patch");
  if (diff !== undefined) await fs.writeFile(diff, diffText ?? "");
  const result = join(folder, "result.json");
  return { changedFiles, codeFolder, diff, pullRequest, result };
}
