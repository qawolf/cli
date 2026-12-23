import { reviewPrepareMessages } from "~/core/messages/reviewPrepare.js";

import { PrepareFailure } from "./failure.js";
import { type Git, type GitDeps, makeGit } from "./git.js";

const headRef = "refs/qawolf-code-review/head";
const depth = 50;

/**
 * The pull request picks which filter a file goes through, and the machine's
 * git config says what that filter runs, such as Git LFS. An empty command
 * turns a filter off.
 */
async function readFiltersOff(deps: GitDeps): Promise<string[]> {
  const names = await makeGit(deps)("read git's settings", [
    "config",
    "--null",
    "--name-only",
    "--list",
  ]);
  const filters = new Set(
    names.split("\0").flatMap((name) => {
      const filter = /^(filter\.[\s\S]+)\.[^.]+$/.exec(name)?.[1];
      return filter === undefined ? [] : [filter];
    }),
  );
  return [...filters].flatMap((filter) => [
    `${filter}.smudge=`,
    `${filter}.clean=`,
    `${filter}.process=`,
    `${filter}.required=false`,
  ]);
}

async function readDepth(git: Git): Promise<string[]> {
  // A depth would cut the history of a checkout that has all of it.
  const isShallow = await git("read this checkout", [
    "rev-parse",
    "--is-shallow-repository",
  ]);
  return isShallow.trim() === "true" ? [`--depth=${String(depth)}`] : [];
}

const succeeds = (work: Promise<string>): Promise<boolean> =>
  work.then(
    () => true,
    () => false,
  );

export async function fetchCommits({
  commits,
  deps,
  serverUrl,
  token,
}: {
  commits: readonly string[];
  deps: GitDeps;
  serverUrl: string;
  token: string;
}): Promise<boolean> {
  const git = makeGit(deps);
  const isHere = (commit: string) =>
    succeeds(
      git("find an earlier commit", ["cat-file", "-e", `${commit}^{commit}`]),
    );
  const found = await Promise.all(commits.map(isHere));
  const missing = commits.filter((_, index) => found[index] === false);
  if (missing.length === 0) return true;
  const fetchGit = makeGit({ ...deps, auth: { serverUrl, token } });
  return succeeds(
    fetchGit("fetch an earlier commit", [
      "fetch",
      "--no-tags",
      "--no-recurse-submodules",
      ...(await readDepth(git)),
      "origin",
      ...missing,
    ]),
  );
}

/** Puts the pull request's code at `folder`, at exactly `commit`, and runs nothing from it. */
export async function fetchHead({
  commit,
  deps,
  folder,
  pullRequest,
  serverUrl,
  token,
}: {
  commit: string;
  deps: GitDeps;
  folder: string;
  pullRequest: number;
  serverUrl: string;
  token: string;
}): Promise<void> {
  const git = makeGit({ ...deps, config: await readFiltersOff(deps) });
  const fetchGit = makeGit({ ...deps, auth: { serverUrl, token } });

  await fetchGit("fetch the pull request's code", [
    "fetch",
    "--no-tags",
    "--no-recurse-submodules",
    ...(await readDepth(git)),
    "origin",
    `+refs/pull/${String(pullRequest)}/head:${headRef}`,
  ]);
  const history = await git("read the pull request's commits", [
    "rev-list",
    headRef,
  ]);
  if (!history.split("\n").includes(commit))
    throw new PrepareFailure(reviewPrepareMessages.headMoved(commit));

  await git("clear an earlier copy of the code", ["worktree", "prune"]);
  await git("write the pull request's code to its folder", [
    "worktree",
    "add",
    "--detach",
    folder,
    commit,
  ]);
}
