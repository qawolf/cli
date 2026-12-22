import { afterEach, describe, expect, it } from "bun:test";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { chmod, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { defaultSpawn } from "~/shell/spawn.js";
import { makeTmpDirTracker } from "~/shell/tmpDir.testUtils.js";

import { fetchHead } from "./fetchHead.js";
import { makeRepository, runGit } from "./repository.testUtils.js";

const tmp = makeTmpDirTracker("qawolf-fetch-head-");
afterEach(() => tmp.cleanup());

const optionsFor = (cwd: string, folder: string, commit: string) => ({
  commit,
  deps: { cwd, env: {}, platform: process.platform, spawn: defaultSpawn },
  folder,
  pullRequest: 12,
  serverUrl: "https://github.com",
  token: "secret-token",
});

describe("fetchHead", () => {
  it("writes the code and runs nothing that the pull request asks for", async () => {
    const root = await tmp.makeTmpDir();
    const { checkout, commit, pushPullRequest, work } =
      await makeRepository(root);
    await commit({ ".gitattributes": "*.ts filter=evil\n", "src/a.ts": "x\n" });
    // A link made through the index, since Windows can't always make one.
    await writeFile(join(root, "target"), "/etc/passwd");
    const target = join(root, "target");
    const blob = await runGit(work, "hash-object", "-w", target);
    const entry = `120000,${blob},leak`;
    await runGit(work, "update-index", "--add", "--cacheinfo", entry);
    await runGit(work, "commit", "-q", "-m", "link");
    const head = await runGit(work, "rev-parse", "HEAD");
    await pushPullRequest();

    const filter = "touch FILTER_RAN; cat; exit 1";
    await runGit(checkout, "config", "filter.evil.smudge", filter);
    await runGit(checkout, "config", "filter.evil.required", "true");
    const hook = join(checkout, ".git/hooks/post-checkout");
    const marker = join(root, "HOOK_RAN").replaceAll("\\", "/");
    await writeFile(hook, `#!/bin/sh\ntouch "${marker}"\n`);
    await chmod(hook, 0o755);

    const folder = join(root, "head");
    await fetchHead(optionsFor(checkout, folder, head));

    expect(readFileSync(join(folder, "src/a.ts"), "utf8").trim()).toBe("x");
    expect(lstatSync(join(folder, "leak")).isSymbolicLink()).toBe(false);
    expect(readFileSync(join(folder, "leak"), "utf8")).toBe("/etc/passwd");
    expect(existsSync(marker)).toBe(false);
    expect(existsSync(join(checkout, "FILTER_RAN"))).toBe(false);
    const config = readFileSync(join(checkout, ".git/config"), "utf8");
    expect(config).not.toMatch(/extraheader|secret-token/);
  });

  it("refuses a commit that someone pushed over", async () => {
    const root = await tmp.makeTmpDir();
    const { checkout, commit, pushPullRequest, work } =
      await makeRepository(root);
    const old = await commit({ "src/a.ts": "first\n" });
    await runGit(work, "reset", "-q", "--hard", "HEAD~1");
    await commit({ "src/a.ts": "second\n" });
    await pushPullRequest();
    const folder = join(root, "head");
    const outcome = await fetchHead(optionsFor(checkout, folder, old)).then(
      () => "written",
      (error: unknown) => String(error),
    );
    expect(outcome).toContain("no longer on the pull request");
    expect(existsSync(folder)).toBe(false);
  });
});
