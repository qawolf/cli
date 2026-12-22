import { afterEach, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { makeDefaultFs } from "~/shell/fs.js";
import { defaultSpawn } from "~/shell/spawn.js";
import { makeTmpDirTracker } from "~/shell/tmpDir.testUtils.js";

import { prepareLocalReview } from "./prepareLocalReview.js";
import { makeRepository, runGit } from "./repository.testUtils.js";

const tmp = makeTmpDirTracker("qawolf-local-review-");
afterEach(() => tmp.cleanup());

const review = (root: string, base: string) =>
  prepareLocalReview({
    base,
    cwd: join(root, "work", "src"),
    env: {},
    folder: join(root, "out"),
    fs: makeDefaultFs(),
    platform: process.platform,
    spawn: defaultSpawn,
  });

describe("prepareLocalReview", () => {
  it("reviews the branch with its renames and what isn't committed yet", async () => {
    const root = await tmp.makeTmpDir();
    const { commit, work } = await makeRepository(root);
    await runGit(work, "checkout", "-q", "-b", "feature");
    await runGit(work, "mv", "src/a.ts", "src/b.ts");
    await commit({ "src/c.ts": "new\n" });
    await writeFile(join(work, "AGENTS.md"), "Be safe.\nBe kind.\n");

    const result = await review(root, "main");

    if (result.type !== "ready") throw new Error(JSON.stringify(result));
    const list = readFileSync(join(root, "out/changed-files.md"), "utf8");
    expect(list).toContain("src/b.ts (renamed, was src/a.ts");
    expect(list).toContain("src/c.ts (added, +1 -0): line 1");
    expect(list).toContain("AGENTS.md (modified, +1 -0): line 2");
    expect(readFileSync(result.promptFile, "utf8")).toContain("- `AGENTS.md`");
  });

  it("says so when there is nothing to review", async () => {
    const root = await tmp.makeTmpDir();
    await makeRepository(root);
    expect(await review(root, "main")).toEqual({ type: "nothing" });
  });

  it("names a base it can't find, even one that looks like a flag", async () => {
    const root = await tmp.makeTmpDir();
    await makeRepository(root);
    const result = await review(root, "--all");
    expect(result).toMatchObject({ type: "failed" });
    expect(JSON.stringify(result)).toContain("--all");
  });
});
