import { join } from "node:path";

import { maxDiffLength } from "~/core/review/prompt/dataFiles.js";
import { readCompareStatus } from "~/domains/review/pullRequest/readChangedFiles.js";

import { PrepareFailure } from "./failure.js";
import { fetchCommits } from "./fetchHead.js";
import { type GitDeps, makeGit } from "./git.js";
import type { PrepareInput } from "./types.js";

type Since = {
  from: string | undefined;
  headSha: string;
  mergeBase: string;
  mergeBaseBefore: string;
};

const nothingChanged =
  "Nothing changed in this pull request. The new commits only bring in its base branch.\n";

const isFullCommitId = (text: string): boolean =>
  /^[0-9a-f]{40,64}$/.test(text);

async function isOnlyNewerBase(
  ref: PrepareInput["ref"],
  { from, to }: { from: string; to: string },
): Promise<boolean> {
  if (from === to) return true;
  const answer = await readCompareStatus({ ...ref, from, to });
  return answer.type === "ok" && answer.data.status === "ahead";
}

async function mergeNewerBase(
  deps: GitDeps,
  { from, mergeBase, mergeBaseBefore }: Since & { from: string },
): Promise<string | undefined> {
  if (mergeBase === mergeBaseBefore) return from;
  const cleanOrConflicted = [0, 1];
  const git = makeGit({ ...deps, successCodes: cleanOrConflicted });
  try {
    const merged = await git("merge the base branch again", [
      "merge-tree",
      "--write-tree",
      "--no-messages",
      `--merge-base=${mergeBaseBefore}`,
      from,
      mergeBase,
    ]);
    const [tree = ""] = merged.split("\n");
    return isFullCommitId(tree) ? tree : undefined;
  } catch (error) {
    if (error instanceof PrepareFailure) return undefined;
    throw error;
  }
}

/** Undefined when the whole pull request has to be read again. */
export async function writeChangeSince(
  { folder, fs, git: deps, ref, runner }: PrepareInput,
  { from, headSha, mergeBase, mergeBaseBefore }: Since,
): Promise<string | undefined> {
  if (from === undefined || from === headSha) return undefined;
  const commits = [from, mergeBaseBefore, mergeBase];
  if (!commits.every(isFullCommitId)) return undefined;
  const bases = { from: mergeBaseBefore, to: mergeBase };
  if (!(await isOnlyNewerBase(ref, bases))) return undefined;
  const isHere = await fetchCommits({
    commits,
    deps,
    serverUrl: runner.GITHUB_SERVER_URL,
    token: runner.GH_TOKEN,
  });
  if (!isHere) return undefined;

  const reviewed = await mergeNewerBase(deps, {
    from,
    headSha,
    mergeBase,
    mergeBaseBefore,
  });
  if (reviewed === undefined) return undefined;
  const diff = await makeGit(deps)("compare with the last review", [
    "diff",
    "--no-color",
    "--no-ext-diff",
    "--no-textconv",
    reviewed,
    headSha,
  ]);
  if (diff.length > maxDiffLength) return undefined;
  const path = join(folder, "changes-since-last-review.patch");
  await fs.writeFile(path, diff === "" ? nothingChanged : diff);
  return path;
}
