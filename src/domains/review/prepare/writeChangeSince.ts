import { join } from "node:path";

import type { ChangedFile } from "~/core/review/changedFile.js";
import { maxDiffLength } from "~/core/review/prompt/dataFiles.js";
import { readCompareStatus } from "~/domains/review/pullRequest/readChangedFiles.js";

import { fetchCommits } from "./fetchHead.js";
import { makeGit } from "./git.js";
import type { PrepareInput } from "./types.js";

type Since = {
  files: readonly ChangedFile[];
  from: string | undefined;
  headSha: string;
  mergeBase: string;
  mergeBaseBefore: string;
};

const nothingChanged =
  "Nothing changed in the files of this pull request. The new commits only bring in its base branch.\n";

const isFullCommitId = (text: string): boolean =>
  /^[0-9a-f]{40,64}$/.test(text);

const namesOf = ({ path, previousPath }: ChangedFile): string[] =>
  previousPath === undefined ? [path] : [path, previousPath];

async function isOnlyNewerBase(
  ref: PrepareInput["ref"],
  { from, to }: { from: string; to: string },
): Promise<boolean> {
  if (from === to) return true;
  const answer = await readCompareStatus({ ...ref, from, to });
  return answer.type === "ok" && answer.data.status === "ahead";
}

/** Undefined when the whole pull request has to be read again. */
export async function writeChangeSince(
  { folder, fs, git: deps, ref, runner }: PrepareInput,
  { files, from, headSha, mergeBase, mergeBaseBefore }: Since,
): Promise<string | undefined> {
  if (from === undefined || from === headSha) return undefined;
  if (![from, mergeBaseBefore].every(isFullCommitId)) return undefined;
  const bases = { from: mergeBaseBefore, to: mergeBase };
  if (!(await isOnlyNewerBase(ref, bases))) return undefined;
  const isHere = await fetchCommits({
    commits: [from, mergeBaseBefore],
    deps,
    serverUrl: runner.GITHUB_SERVER_URL,
    token: runner.GH_TOKEN,
  });
  if (!isHere) return undefined;

  const git = makeGit(deps);
  const compare = (what: string, args: readonly string[]) =>
    git(what, [
      "--literal-pathspecs",
      "diff",
      "--no-color",
      "--no-ext-diff",
      "--no-textconv",
      ...args,
    ]);
  const before = await compare("list what the last review read", [
    "--name-only",
    "--no-renames",
    "-z",
    mergeBaseBefore,
    from,
  ]);
  const names = before.split("\0").filter((name) => name !== "");
  const paths = new Set([...names, ...files.flatMap(namesOf)]);
  if (paths.size === 0) return undefined;
  const diff = await compare("compare with the last review", [
    from,
    headSha,
    "--",
    ...paths,
  ]);
  if (diff.length > maxDiffLength) return undefined;
  const path = join(folder, "changes-since-last-review.patch");
  await fs.writeFile(path, diff === "" ? nothingChanged : diff);
  return path;
}
