import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

import { defaultSpawn } from "~/shell/spawn.js";

/** Runs git with no settings from the machine's own user. */
export async function runGit(cwd: string, ...args: string[]): Promise<string> {
  const identity = ["-c", "user.name=t", "-c", "user.email=t@example.com"];
  const flags = [...identity, "-c", "commit.gpgsign=false", "-C", cwd];
  const result = await defaultSpawn("git", [...flags, ...args], {
    platform: process.platform,
  });
  if (result.exitCode !== 0) throw new Error(result.stderr);
  return result.stdout.trim();
}

/** A bare `origin`, a folder to commit from, and a shallow checkout of `main`, as in GitHub Actions. */
export async function makeRepository(root: string) {
  const origin = join(root, "origin.git");
  const work = join(root, "work");
  const checkout = join(root, "checkout");
  await mkdir(work, { recursive: true });
  await runGit(root, "init", "-q", "--bare", "-b", "main", origin);
  await runGit(work, "init", "-q", "-b", "main");
  await runGit(work, "remote", "add", "origin", pathToFileURL(origin).href);

  async function commit(files: Record<string, string>): Promise<string> {
    for (const [path, content] of Object.entries(files)) {
      await mkdir(dirname(join(work, path)), { recursive: true });
      await writeFile(join(work, path), content);
    }
    await runGit(work, "add", "-A");
    await runGit(work, "commit", "-q", "--allow-empty", "-m", "change");
    return runGit(work, "rev-parse", "HEAD");
  }

  await commit({ "AGENTS.md": "Be safe.\n", "src/a.ts": "one\ntwo\n" });
  await runGit(work, "push", "-q", "origin", "main");
  const url = pathToFileURL(origin).href;
  await runGit(root, "clone", "-q", "--depth=1", url, checkout);
  return {
    checkout,
    commit,
    pushPullRequest: () =>
      runGit(work, "push", "-q", "--force", "origin", "HEAD:refs/pull/12/head"),
    work,
  };
}
