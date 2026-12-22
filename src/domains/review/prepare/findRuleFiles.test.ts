import { afterEach, expect, it } from "bun:test";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { makeDefaultFs } from "~/shell/fs.js";
import { makeTmpDirTracker } from "~/shell/tmpDir.testUtils.js";

import { findRuleFiles } from "./findRuleFiles.js";

const tmp = makeTmpDirTracker("qawolf-rule-files-");
afterEach(() => tmp.cleanup());

it("finds the rules when the change turns a file into a folder", async () => {
  const cwd = await tmp.makeTmpDir();
  await writeFile(join(cwd, "AGENTS.md"), "Be safe.\n");
  await writeFile(join(cwd, "cart"), "a file\n");
  const added = { additions: 1, deletions: 0, status: "added" };
  const rules = await findRuleFiles({
    cwd,
    files: [{ ...added, path: "cart/index.ts" }],
    fs: makeDefaultFs(),
  });
  expect(rules).toEqual({ nearby: ["AGENTS.md"] });
});
