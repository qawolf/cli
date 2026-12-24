import { join } from "node:path";

import { chooseComments } from "~/core/review/comments.js";
import { buildReviewPrompt } from "~/core/review/prompt/buildReviewPrompt.js";
import type { Fs } from "~/shell/fs.js";

import { readSkill } from "./chooseAgent.js";
import { PrepareFailure } from "./failure.js";
import { findRuleFiles } from "./findRuleFiles.js";
import { type GitDeps, makeGit } from "./git.js";
import { readLocalChanges } from "./localChanges.js";
import { writeChange } from "./writeChange.js";

export type LocalReview =
  | { message: string; type: "failed" }
  | { type: "nothing" }
  | { promptFile: string; resultFile: string; type: "ready" };

/**
 * The review a pull request would get, for the branch in this checkout and with
 * no calls to GitHub. Files git doesn't track yet are not part of it.
 */
export async function prepareLocalReview({
  base,
  folder,
  fs,
  ...gitDeps
}: GitDeps & {
  /** What the branch will merge into, such as `origin/main`. */
  base: string;
  /** Where to write the prompt. Keep it out of the repository. */
  folder: string;
  fs: Fs;
}): Promise<LocalReview> {
  const git = makeGit(gitDeps);
  try {
    const root = await git("find the repository", [
      "rev-parse",
      "--show-toplevel",
    ]);
    const cwd = root.replace(/\r?\n$/, "");
    const rootGit = makeGit({ ...gitDeps, cwd });
    const { files, startCommit } = await readLocalChanges(rootGit, base);
    if (files.length === 0) return { type: "nothing" };
    const log = await rootGit("read the commits", [
      "log",
      "--reverse",
      "--format=%B",
      `${startCommit}..HEAD`,
    ]);
    await fs.mkdir(folder, { recursive: true });
    const promptFiles = await writeChange({
      codeFolder: undefined,
      files,
      folder,
      fs,
      isCut: false,
      text: {
        author: "you",
        baseBranch: base,
        body: log,
        headBranch: "this branch",
        title: "Not opened yet. The description is the commit messages.",
      },
    });
    await fs.rm(promptFiles.result, { force: true });
    const promptFile = join(folder, "prompt.md");
    const prompt = buildReviewPrompt({
      comments: chooseComments(await readSkill(fs, cwd)),
      earlier: { open: undefined, settled: undefined },
      files: promptFiles,
      isListCut: false,
      rules: await findRuleFiles({ cwd, files, fs }),
      subject: "the change on this branch",
    });
    await fs.writeFile(promptFile, prompt);
    return { promptFile, resultFile: promptFiles.result, type: "ready" };
  } catch (error) {
    if (error instanceof PrepareFailure)
      return { message: error.message, type: "failed" };
    throw error;
  }
}
