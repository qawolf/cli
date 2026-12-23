import { join } from "node:path";

import type { ChangedFile } from "~/core/review/changedFile.js";
import type { ReviewPromptInput } from "~/core/review/prompt/types.js";
import { readChangedFiles } from "~/domains/review/pullRequest/readChangedFiles.js";
import { readMergeBase } from "~/domains/review/pullRequest/readMergeBase.js";
import { readPullRequest } from "~/domains/review/pullRequest/readPullRequest.js";
import {
  readSummary,
  type Summary,
} from "~/domains/review/pullRequest/readSummary.js";
import { reasonToSkip } from "~/domains/review/pullRequest/reasonToSkip.js";
import type { PullRequest } from "~/domains/review/pullRequest/types.js";

import { dataOf } from "./failure.js";
import { fetchHead } from "./fetchHead.js";
import { findRuleFiles } from "./findRuleFiles.js";
import type { PrepareInput } from "./types.js";
import { textOf, writeChange } from "./writeChange.js";

export async function readOpenPullRequest(ref: PrepareInput["ref"]): Promise<
  | {
      mergeBase: string;
      pullRequest: PullRequest;
      summary: Summary | undefined;
      type: "open";
    }
  | { reason: string; type: "nothing" }
> {
  const pullRequest = dataOf(
    await readPullRequest(ref),
    "read the pull request",
  );
  const reason = reasonToSkip(pullRequest);
  if (reason !== undefined) return { reason, type: "nothing" };
  const summary = dataOf(await readSummary(ref), "read the last review");
  const mergeBase = dataOf(
    await readMergeBase(ref, pullRequest),
    "compare the branches",
  );
  return { mergeBase, pullRequest, summary, type: "open" };
}

/** Puts the code and what describes it in files, for any prompt about this pull request. */
export async function writeCode(
  { folder, fs, git, ref, runner }: PrepareInput,
  pullRequest: PullRequest,
): Promise<
  Omit<ReviewPromptInput, "openFindings"> & { changes: ChangedFile[] }
> {
  const { files, isCut } = dataOf(
    await readChangedFiles(ref),
    "read the changed files",
  );
  const codeFolder = join(folder, "head");
  await fetchHead({
    commit: pullRequest.headSha,
    deps: git,
    folder: codeFolder,
    pullRequest: ref.number,
    serverUrl: runner.GITHUB_SERVER_URL,
    token: runner.GH_TOKEN,
  });
  return {
    changes: files,
    files: await writeChange({
      codeFolder,
      files,
      folder,
      fs,
      isCut,
      text: textOf(pullRequest),
    }),
    isListCut: isCut,
    rules: await findRuleFiles({ cwd: git.cwd, files, fs }),
    subject: `pull request #${String(ref.number)} in ${ref.repository}`,
  };
}
