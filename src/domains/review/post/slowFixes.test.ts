import { describe, expect, it } from "bun:test";

import { idIn, makeFixable, skillWith } from "./fixable.testUtils.js";
import { slowResult, twiceSaved } from "./results.testUtils.js";
import { replyTo, runPost, seen } from "./runPost.testUtils.js";

const slowDatabase = "always-slow: src/db.ts";

describe("blocking findings in a Slow pull request", () => {
  const slowReview = { ...slowResult, findings: [twiceSaved] };
  const fixesAll = skillWith(slowDatabase, "auto-fix: all");

  it("are left alone, and the log says how to change that", async () => {
    const pull = makeFixable();
    const { log } = await runPost(pull, slowReview);
    expect([pull.commits, pull.started]).toEqual([[], []]);
    expect(seen(pull.threads[0]?.body)).toContain("To fix it: Save one");
    expect(log).toContain("set auto-fix to all");
  });

  it("are fixed when the team's skill says auto-fix: all", async () => {
    const pull = { ...makeFixable(), skill: fixesAll };
    await runPost(pull, slowReview);
    expect(pull.commits.map(({ files }) => files)).toEqual([
      { "src/db.ts": "x\nb\n" },
    ]);
    expect(pull.labels).toEqual(["slow lane"]);
    expect(pull.reviews.some(({ state }) => state === "APPROVED")).toBe(false);
  });

  it("are fixed when someone who can push asks, in always Slow files too", async () => {
    const pull = { ...makeFixable(), skill: skillWith(slowDatabase) };
    await runPost(pull, slowReview);
    const edits = [
      { endLine: 1, file: "src/db.ts", replacement: "x", startLine: 1 },
    ];
    const id = idIn(pull.threads[0]?.body);
    const answers = [{ action: "fix" as const, edits, id, note: "Done." }];
    const run = replyTo(pull, "Please fix it.");
    await runPost(pull, { answers, version: 1 }, run);
    expect(pull.commits).toHaveLength(1);
    expect(pull.started).toHaveLength(1);
  });

  it("are not fixed for a setting it doesn't know", async () => {
    const skill = skillWith("auto-fix: slow");
    const pull = { ...makeFixable(), skill };
    const { log } = await runPost(pull, slowReview);
    expect(pull.commits).toEqual([]);
    expect(log).toContain("not fast, all or off");
  });

  it("never change the review skill itself, also where a link leads to it", async () => {
    const real = ".agents/ours/code-review/SKILL.md";
    const text = skillWith("auto-fix: all");
    const pull = {
      ...makeFixable(),
      code: { [real]: text },
      tree: {
        [real]: text,
        ".agents/skills/code-review": { link: "../ours/code-review/" },
      },
    };
    const edits = [{ endLine: 1, file: real, replacement: "x", startLine: 1 }];
    const fix = { edits, kind: "edits" as const, summary: "Do it." };
    const { log } = await runPost(pull, {
      ...slowResult,
      findings: [{ ...twiceSaved, fix }],
    });
    expect(pull.commits).toEqual([]);
    expect(log).toContain(`Only a person changes ${real}.`);
  });
});
