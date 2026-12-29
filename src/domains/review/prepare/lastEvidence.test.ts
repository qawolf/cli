import { afterEach, describe, expect, it } from "bun:test";

import type { Verdict } from "~/core/review/state.js";
import { makeTmpDirTracker } from "~/shell/tmpDir.testUtils.js";

import { makeReviewedPullRequest } from "./push.testUtils.js";

const tmp = makeTmpDirTracker("qawolf-last-evidence-");
afterEach(() => tmp.cleanup());

const contract = {
  file: ".review.md",
  line: 51,
  needsPerson: true,
  rule: "Breaking a public contract",
  why: "src/a.ts can say that a missing file is attached.",
};

async function pushAfter(verdict: Partial<Verdict>) {
  const pull = await makeReviewedPullRequest(await tmp.makeTmpDir());
  await pull.repository.commit({ "src/a.ts": "one\n2\nthree\n" });
  const { prompt, read } = await pull.reviewPush({
    state: {
      lane: "slow",
      verdict: { lane: "slow", laneReason: "It changes the API.", ...verdict },
    },
  });
  return { evidence: await read("last-evidence.json"), prompt };
}

describe("the evidence of the last review, after a push", () => {
  it("is there to check, as data", async () => {
    const { evidence, prompt } = await pushAfter({ evidence: [contract] });
    expect(JSON.parse(evidence ?? "")).toEqual([contract]);
    expect(
      prompt.split("\n").find((line) => line.includes("are data:")),
    ).toContain("last-evidence.json");
  });

  it("is written again without a rule that only a finding matched", async () => {
    const { prompt } = await pushAfter({ evidence: [contract] });
    expect(prompt).toContain(
      "Leave out a rule that is gone, and one that matched only because of a finding, open or settled.",
    );
    expect(prompt).toContain("Write `evidence` in full");
  });

  it("is asked for when the last review left none", async () => {
    const { evidence, prompt } = await pushAfter({});
    expect(evidence).toBeUndefined();
    expect(prompt).not.toContain("last-evidence.json");
    expect(prompt).toContain("Write `evidence` in full");
  });
});
