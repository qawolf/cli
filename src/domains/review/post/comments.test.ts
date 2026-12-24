import { describe, expect, it } from "bun:test";

import { skillWith } from "./fixable.testUtils.js";
import { makePullRequest } from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved } from "./results.testUtils.js";
import { checksOf, runPost } from "./runPost.testUtils.js";

const small = {
  ...twiceSaved,
  level: "suggestion" as const,
  title: "The label is cut off on a phone",
};

async function postWith(...settings: string[]) {
  const pull = makePullRequest();
  pull.skill = skillWith(...settings);
  await runPost(pull, makeResult({ findings: [twiceSaved, small] }));
  return pull;
}

describe("the comments setting", () => {
  it.each([
    ["blocking", 1],
    ["bugs", 2],
    ["all", 2],
  ])(
    "with %s, posts %d of a blocking and a small one",
    async (value, count) => {
      const pull = await postWith(`comments: ${value}`);
      expect(pull.threads).toHaveLength(count);
      expect(pull.threads[0]?.body).toContain("**Blocking: ");
      expect(checksOf(pull)[0]?.conclusion).toBe("failure");
    },
  );
});
