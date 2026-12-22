import { reviewInitMessages } from "~/core/messages/reviewInit.js";

import {
  gitIn,
  InitFailure,
  type ToolDeps,
  withoutCredentials,
} from "./tools.js";

export type Repository = {
  root: string;
  remote: string;
  /** `owner/name` */
  name: string;
};

const githubUrl =
  /^(?:https?:\/\/(?:[^@/]+@)?github\.com\/|(?:ssh:\/\/)?git@github\.com[:/]|ssh:\/\/git@ssh\.github\.com(?::\d+)?\/)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i;

export async function readRepository(
  deps: ToolDeps,
  cwd: string,
): Promise<Repository> {
  const top = await gitIn(deps, cwd)(["rev-parse", "--show-toplevel"]);
  if (top.exitCode === -1) throw new InitFailure(reviewInitMessages.gitMissing);
  if (top.exitCode !== 0)
    throw new InitFailure(reviewInitMessages.notRepository);
  const root = top.stdout.trim();
  const git = gitIn(deps, root);
  const remotes = (await git(["remote"])).stdout.split("\n").filter(Boolean);
  const originFirst = remotes.toSorted(
    (left, right) => Number(right === "origin") - Number(left === "origin"),
  );
  for (const remote of originFirst) {
    // The address as written: `insteadOf` rules change what git dials, not where this is.
    const url = await git(["config", "--get", `remote.${remote}.url`]);
    const name = githubUrl.exec(url.stdout.trim())?.[1];
    if (name) return { name, remote, root };
  }
  throw new InitFailure(reviewInitMessages.noGitHubRemote);
}

export async function readDefaultBranch(
  deps: ToolDeps,
  { remote, root }: Repository,
): Promise<string> {
  const git = gitIn(deps, root);
  const asked = await git(["ls-remote", "--symref", remote, "HEAD"]);
  const answered = /^ref: refs\/heads\/(.+)\tHEAD$/m.exec(asked.stdout)?.[1];
  if (answered) return answered;
  // Without a network, what the last fetch or clone noted.
  const noted = await git([
    "symbolic-ref",
    "--short",
    `refs/remotes/${remote}/HEAD`,
  ]);
  const branch = noted.stdout.trim().slice(remote.length + 1);
  if (noted.exitCode === 0 && branch) return branch;
  throw new InitFailure(
    reviewInitMessages.noDefaultBranch(withoutCredentials(asked.stderr)),
  );
}

/** Fetches a branch and answers the ref that now points to it. */
export async function fetchBranch(
  deps: ToolDeps,
  { remote, root }: Repository,
  branch: string,
): Promise<string> {
  const ref = `refs/remotes/${remote}/${branch}`;
  const fetched = await gitIn(
    deps,
    root,
  )(["fetch", "--no-tags", remote, `+refs/heads/${branch}:${ref}`]);
  if (fetched.exitCode === 0) return ref;
  throw new InitFailure(
    reviewInitMessages.noDefaultBranch(withoutCredentials(fetched.stderr)),
  );
}
