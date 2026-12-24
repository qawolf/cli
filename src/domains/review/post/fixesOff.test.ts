import { describe, expect, it } from "bun:test";

import { idIn, makeFixable, skillWith } from "./fixable.testUtils.js";
import { makeResult, twiceSaved } from "./results.testUtils.js";
import { replyTo, runPost } from "./runPost.testUtils.js";

describe("a team whose review skill says auto-fix: off", () => {
  const review = makeResult({ findings: [twiceSaved] });
  const withSetting = (setting: string) => ({
    ...makeFixable(),
    skill: skillWith(setting),
  });

  it("gets no fix in the Fast lane without asking", async () => {
    const byDefault = withSetting("auto-fix: fast");
    await runPost(byDefault, review);
    expect(byDefault.commits).toHaveLength(1);

    const pull = withSetting("auto-fix: off");
    const { log } = await runPost(pull, review);
    expect([pull.commits, pull.started]).toEqual([[], []]);
    expect(log).toContain("auto-fix is off");
  });

  it("still gets a fix that someone who can push asks for", async () => {
    const pull = withSetting("auto-fix: off");
    await runPost(pull, review);
    const edits = [
      { endLine: 1, file: "src/db.ts", replacement: "x", startLine: 1 },
    ];
    const id = idIn(pull.threads[0]?.body);
    const answers = [{ action: "fix" as const, edits, id, note: "Done." }];
    const run = replyTo(pull, "Please fix it.");
    await runPost(pull, { answers, version: 1 }, run);
    expect(pull.commits).toHaveLength(1);
  });
});
