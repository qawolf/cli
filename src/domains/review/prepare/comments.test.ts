import { afterEach, describe, expect, it } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { reviewSkillPath } from "~/core/review/names.js";
import { makeTmpDirTracker } from "~/shell/tmpDir.testUtils.js";

import { makePullRequest } from "./prepare.testUtils.js";

const tmp = makeTmpDirTracker("qawolf-comments-");
afterEach(() => tmp.cleanup());

describe("the comments setting of the review skill", () => {
  it.each([
    ["all", "wants to hear about nitpicks too"],
    ["blocking", "only about blocking problems"],
    ["bugs", "Leave out every nitpick"],
  ])("tells the agent what %s means", async (value, words) => {
    const { prepare, repository } = await makePullRequest(
      await tmp.makeTmpDir(),
    );
    const file = join(repository.checkout, reviewSkillPath);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, `---\nmetadata:\n  comments: ${value}\n---\n`);
    const { read } = await prepare();
    expect(await read("prompt.md")).toContain(words);
  });
});
