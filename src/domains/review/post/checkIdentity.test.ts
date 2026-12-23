import { describe, expect, it } from "bun:test";

import { readStateBlock } from "~/core/review/state.js";

import {
  type FakePullRequest,
  headSha,
  makePullRequest,
  mergeBase,
  queueCommit,
} from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved } from "./results.testUtils.js";
import { dispatchOf, replyTo, runPost } from "./runPost.testUtils.js";

const otherBase = "0ddba5e".padEnd(40, "0");

const identitiesOf = ({ checks }: FakePullRequest) =>
  checks.map(({ body }) => body["external_id"]);

function withPassedCheck(identity?: string) {
  const pull = makePullRequest();
  pull.checks.push({
    app: "qa-wolf",
    body: { conclusion: "success", external_id: identity },
    commit: headSha,
    id: 1,
  });
  return pull;
}

describe("which change a check is for", () => {
  it("names the pull request and where the reviewed change starts", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    expect(identitiesOf(pull)).toEqual([`pull/12/merge-base/${mergeBase}`]);
  });

  it("remembers the base branch, so another one gets a review of its own", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    expect(readStateBlock(pull.comments[0]?.body ?? "")).toMatchObject({
      reviewedBaseBranch: "main",
      reviewedMergeBase: mergeBase,
    });
  });

  it("names the new base once the same commit is reviewed again", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    pull.mergeBase = otherBase;
    await runPost(pull, makeResult(), { mergeBase: otherBase });
    expect(identitiesOf(pull)).toEqual([
      `pull/12/merge-base/${mergeBase}`,
      `pull/12/merge-base/${otherBase}`,
    ]);
  });

  it("names no base when the review job stopped before it knew one", async () => {
    const pull = makePullRequest();
    await runPost(pull, undefined, { mergeBase: "", reviewed: "" });
    expect(identitiesOf(pull)).toEqual(["pull/12"]);
  });

  it("does not let a reply pass a change that nobody reviewed", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult({ findings: [twiceSaved] }));
    pull.mergeBase = otherBase;
    const { writes } = await runPost(pull, undefined, {
      ...replyTo(pull, "This is on purpose."),
      mergeBase: otherBase,
    });
    expect(writes).toEqual([]);
    expect(identitiesOf(pull)).toEqual([`pull/12/merge-base/${mergeBase}`]);
  });

  it("refuses a base that isn't a commit", async () => {
    const pull = makePullRequest();
    const { answer, writes } = await runPost(pull, makeResult(), {
      mergeBase: "main",
    });
    expect(answer?.error).toContain("--merge-base");
    expect(writes).toEqual([]);
  });
});

describe("two pull requests at one commit", () => {
  const other = `pull/120/merge-base/${mergeBase}`;

  it("keep a check each", async () => {
    const pull = withPassedCheck(other);
    await runPost(pull, makeResult({ findings: [twiceSaved] }));
    expect(identitiesOf(pull)).toEqual([
      other,
      `pull/12/merge-base/${mergeBase}`,
    ]);
    expect(pull.checks.map(({ body }) => body["conclusion"])).toEqual([
      "success",
      "failure",
    ]);
  });

  it("don't pass each other in the merge queue", async () => {
    const pull = withPassedCheck(other);
    await runPost(pull, undefined, {
      payload: dispatchOf({ "queue-commit": queueCommit }),
    });
    expect(pull.checks[1]?.body["conclusion"]).toBe("failure");
  });

  it.each([
    ["another base", `pull/12/merge-base/${otherBase}`, [], 1],
    [
      "this base, before a run that got no result",
      `pull/12/merge-base/${mergeBase}`,
      [{ conclusion: "failure", external_id: "pull/12" }],
      0,
    ],
  ])(
    "don't pass the merge queue on a review of %s",
    async (_, own, later, reviews) => {
      const pull = withPassedCheck(own);
      for (const body of later)
        pull.checks.push({ app: "qa-wolf", body, commit: headSha, id: 2 });
      await runPost(pull, undefined, {
        payload: dispatchOf({ "queue-commit": queueCommit }),
      });
      expect(pull.checks.at(-1)?.body["conclusion"]).toBe("failure");
      expect(pull.started).toHaveLength(reviews);
    },
  );

  it("don't share an old check in the merge queue once one of them has its own", async () => {
    const pull = withPassedCheck();
    pull.checks.push({
      app: "qa-wolf",
      body: { conclusion: "failure", external_id: other },
      commit: headSha,
      id: 2,
    });
    await runPost(pull, undefined, {
      payload: dispatchOf({ "queue-commit": queueCommit }),
    });
    expect(pull.checks[2]?.body["conclusion"]).toBe("failure");
  });

  it("pass the merge queue on a check from a version that named no pull request", async () => {
    const pull = withPassedCheck();
    await runPost(pull, undefined, {
      payload: dispatchOf({ "queue-commit": queueCommit }),
    });
    expect(pull.checks[1]?.body["conclusion"]).toBe("success");
  });
});
