import { afterEach, describe, expect, it } from "bun:test";

import { parseCheckResult } from "~/core/review/result.js";
import type { FindingState, ReviewState } from "~/core/review/state.js";
import { makeTmpDirTracker } from "~/shell/tmpDir.testUtils.js";

import { makeReviewedPullRequest } from "./push.testUtils.js";

const tmp = makeTmpDirTracker("qawolf-blockers-first-");
afterEach(() => tmp.cleanup());

const finding: FindingState = {
  commentId: 9,
  file: "src/a.ts",
  id: "3f2a9c01b7de",
  level: "blocking",
  line: 2,
  status: "open",
  title: "Orders vanish",
};
const verdict = { lane: "slow" as const, laneReason: "It stores orders." };
const blocked: Partial<ReviewState> = { findings: [finding], verdict };
const folder = (oid: string) => ({
  entries: [{ mode: 0o100644, name: "a.ts", oid }],
});
const compared = {
  body: {
    data: { repository: { before0: folder("one"), now0: folder("two") } },
  },
};
const check = "# Check the open findings of";
const look = "# Look again at";
const everyBlocker = "read the code of every blocking one";

async function pushTwice() {
  const made = await makeReviewedPullRequest(await tmp.makeTmpDir());
  const { first, forkPoint, repository } = made;
  const between = await repository.commit({ "src/b.ts": "in between\n" });
  await repository.pushPullRequest();
  const lastLook = { commit: first, mergeBase: forkPoint, settledSince: [] };
  const state = { ...blocked, lastLook, reviewedCommit: between };
  return { ...made, state };
}

const askedFor = (inputs: object) => ({
  eventName: "workflow_dispatch",
  payload: { inputs: { "pull-request": "12", ...inputs } },
});

describe("a push while a blocking finding is open", () => {
  it("gets the whole review only when that is asked for", async () => {
    const made = await makeReviewedPullRequest(await tmp.makeTmpDir());
    await made.repository.commit({ "src/a.ts": "one\n2\n3\n" });
    const push = { compared, state: blocked };
    const plain = await made.reviewPush({ ...push, ...askedFor({}) });
    expect(plain.prompt).toContain(check);
    const whole = await made.reviewPush({
      ...push,
      ...askedFor({ "whole-pull-request": "true" }),
    });
    expect(whole.prompt).toContain("# Review pull request");
  });

  it("is a check of the findings, with the look at the rest ready behind it", async () => {
    const made = await makeReviewedPullRequest(await tmp.makeTmpDir());
    await made.repository.commit({ "src/a.ts": "one\n2\n3\n" });
    const { prompt, read, since } = await made.reviewPush({
      compared,
      state: blocked,
    });
    expect(prompt).toContain(check);
    expect(prompt).not.toContain(look);
    expect(prompt).not.toContain(everyBlocker);
    expect(prompt).toContain("look-at-everything-new.md");
    expect(await read("look-at-everything-new.md")).toContain(look);
    expect(since).toContain("+3");
  });

  it("shows the pushes in between too", async () => {
    const { repository, reviewPush, state } = await pushTwice();
    await repository.commit({ "src/a.ts": "one\n2\n3\n" });
    const { prompt, since } = await reviewPush({ compared, state });
    expect(prompt).toContain(check);
    expect(since).toContain("+in between");
    expect(since).toContain("+3");
  });

  it("starts no agent for a push without changes, and doesn't call the rest seen", async () => {
    const { repository, reviewPush, state } = await pushTwice();
    await repository.commit({});
    const { prompt, read } = await reviewPush({ compared, state });
    expect(prompt).toContain("# Nothing to review");
    const kept = parseCheckResult((await read("result.json")) ?? "");
    expect(kept).toMatchObject({ result: { settled: [] }, type: "valid" });
  });

  it("is a check when only the base branch moved, because that can fix it", async () => {
    const made = await makeReviewedPullRequest(await tmp.makeTmpDir());
    const { forkPoint, git, repository, reviewPush } = made;
    await git("checkout", "-q", "-b", "newer-main", forkPoint);
    const mergeBase = await repository.commit({ "src/other.ts": "theirs\n" });
    await git("checkout", "-q", "main");
    await git("merge", "-q", "--no-edit", "newer-main");
    const { prompt } = await reviewPush({
      compared,
      mergeBase,
      state: blocked,
    });
    expect(prompt).toContain(check);
    expect(prompt).toContain(everyBlocker);
  });
});

describe("a review once no blocking finding holds the merge", () => {
  it.each(["answered", "disputed", "fixed"] as const)(
    "looks at every push since the last look when the finding is %s",
    async (status) => {
      const { reviewPush, state } = await pushTwice();
      const { prompt, since } = await reviewPush({
        compared,
        state: { ...state, findings: [{ ...finding, status }] },
      });
      expect(prompt).toContain(look);
      expect(since).toContain("+in between");
    },
  );

  it.each([
    ["since the last look", [finding.id], true],
    ["before the last look", [], false],
  ])(
    "asks whether a finding that was settled %s is back only when it can be",
    async (_, settledSince, mayBeBack) => {
      const { reviewPush, state } = await pushTwice();
      const lastLook = { ...state.lastLook, settledSince };
      const findings = [{ ...finding, status: "fixed" as const }];
      const { prompt, read } = await reviewPush({
        compared,
        state: { ...state, findings, lastLook },
      });
      const settled = await read("settled-findings.json");
      expect(prompt.includes("**`mayBeBack`:**")).toBe(mayBeBack);
      expect(settled?.includes('"mayBeBack": true')).toBe(mayBeBack);
    },
  );
});
