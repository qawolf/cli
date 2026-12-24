import { describe, expect, it } from "bun:test";

import { idIn, makeFixable } from "./fixable.testUtils.js";
import { limitOnce } from "./limitRequests.testUtils.js";
import { headSha, root } from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved } from "./results.testUtils.js";
import { runPost } from "./runPost.testUtils.js";

const bot = "github-actions[bot]";

async function fixedAndHeld() {
  const pull = makeFixable();
  await runPost(pull, makeResult({ findings: [twiceSaved] }));
  pull.held = [
    { actor: bot, commit: pull.head, id: 71 },
    { actor: bot, commit: pull.head, id: 72 },
    { actor: "stranger", commit: pull.head, id: 73 },
    { actor: bot, commit: headSha, id: 74 },
  ];
  const settled = [
    {
      how: "fixed" as const,
      id: idIn(pull.threads[0]?.body),
      note: "One result now.",
    },
  ];
  return { pull, settled };
}

describe("the team's CI that GitHub holds on a fix", () => {
  it("starts once the fix passes its review, and nobody else's run does", async () => {
    const { pull, settled } = await fixedAndHeld();
    expect(pull.released).toEqual([]);
    const { answer } = await runPost(pull, makeResult({ settled }), {
      reviewed: pull.head,
    });
    expect(answer).toBeUndefined();
    expect(pull.released).toEqual([71, 72]);
  });

  it.each([`GET ${root}/actions/runs`, `POST ${root}/actions/runs/71/approve`])(
    "starts after a short rate limit on %s",
    async (route) => {
      const { pull, settled } = await fixedAndHeld();
      limitOnce(pull, { route });
      const { answer } = await runPost(pull, makeResult({ settled }), {
        reviewed: pull.head,
      });
      expect(answer).toBeUndefined();
      expect(pull.released).toEqual([71, 72]);
      expect(pull.reviews.at(-1)?.state).toBe("APPROVED");
    },
  );

  it("stays held while the fix has a blocking finding", async () => {
    const { pull } = await fixedAndHeld();
    await runPost(pull, makeResult(), { fix: false, reviewed: pull.head });
    expect(pull.released).toEqual([]);
  });

  it("stays held on a commit this review didn't push", async () => {
    const pull = makeFixable();
    pull.held = [{ actor: bot, commit: headSha, id: 71 }];
    await runPost(pull, makeResult());
    expect(pull.released).toEqual([]);
  });

  it("asks for a person when GitHub refuses to start it", async () => {
    const { pull, settled } = await fixedAndHeld();
    pull.refusesRelease = true;
    const { answer } = await runPost(pull, makeResult({ settled }), {
      reviewed: pull.head,
    });
    expect(answer?.error).toContain("approve the waiting runs");
  });
});
