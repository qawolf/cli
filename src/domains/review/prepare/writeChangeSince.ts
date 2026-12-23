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

export type ChangeSince = {
  hasNews: boolean;
  isSmall: boolean;
  path: string;
};

const maxLinesOfSmallPush = 50;
const allChanges = ["--ignore-submodules=none"];

const countChangedLines = (numstat: string): number =>
  numstat
    .split("\n")
    .flatMap((line) => line.split("\t").slice(0, 2))
    .reduce((total, count) => total + Number(count), 0);

const nothingChanged =
  "Nothing changed in this pull request. The new commits only bring in its base branch, which can settle a finding that is still open.\n";

const bothChangedHeading =
  "The base branch changed these files of the pull request too. The patch leaves out what it changed there:";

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

async function describeFilesBothChanged(
  deps: GitDeps,
  { from, headSha, mergeBase, mergeBaseBefore }: Since & { from: string },
): Promise<string> {
  if (mergeBase === mergeBaseBefore) return "";
  const git = makeGit(deps);
  const listChanged = async (before: string, after: string) => {
    const args = ["diff", ...allChanges, "--name-only", "--no-renames"];
    const names = await git("list what the base branch changed", [
      ...args,
      before,
      after,
    ]);
    return names.split("\n").filter((name) => name !== "");
  };
  const byBase = new Set(await listChanged(mergeBaseBefore, mergeBase));
  const byPullRequest = new Set([
    ...(await listChanged(mergeBaseBefore, from)),
    ...(await listChanged(mergeBase, headSha)),
  ]);
  const byBoth = [...byPullRequest].filter((name) => byBase.has(name));
  if (byBoth.length === 0) return "";
  return `\n${bothChangedHeading}\n${byBoth.map((name) => `- ${name}\n`).join("")}`;
}

/** Undefined when the whole pull request has to be read again. */
export async function writeChangeSince(
  { folder, fs, git: deps, ref, runner }: PrepareInput,
  { from, headSha, mergeBase, mergeBaseBefore }: Since,
): Promise<ChangeSince | undefined> {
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

  const since = { from, headSha, mergeBase, mergeBaseBefore };
  const reviewed = await mergeNewerBase(deps, since);
  if (reviewed === undefined) return undefined;
  const compare = (...options: string[]) =>
    makeGit(deps)("compare with the last review", [
      "diff",
      ...allChanges,
      "--no-color",
      "--no-ext-diff",
      "--no-textconv",
      ...options,
      reviewed,
      headSha,
    ]);
  const diff = await compare();
  const bothChanged = await describeFilesBothChanged(deps, since);
  const patch = `${diff === "" ? nothingChanged : diff}${bothChanged}`;
  if (patch.length > maxDiffLength) return undefined;
  const path = join(folder, "changes-since-last-review.patch");
  await fs.writeFile(path, patch);
  const lines = countChangedLines(await compare("--numstat"));
  return {
    hasNews: diff !== "" || bothChanged !== "",
    isSmall: bothChanged === "" && lines <= maxLinesOfSmallPush,
    path,
  };
}
