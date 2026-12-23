import { afterEach, describe, expect, it } from "bun:test";

import {
  answerMarkerOf,
  findingMarkerOf,
} from "~/core/review/render/markers.js";
import { parseReviewResult } from "~/core/review/result.js";
import type { FindingState, ReviewState } from "~/core/review/state.js";
import { makeTmpDirTracker } from "~/shell/tmpDir.testUtils.js";

import { workflowFor } from "./prepare.testUtils.js";
import { makeReviewedPullRequest, threadsWith } from "./push.testUtils.js";
import { runGit } from "./repository.testUtils.js";

const tmp = makeTmpDirTracker("qawolf-kept-result-");
afterEach(() => tmp.cleanup());

const id = "3f2a9c01b7de";
const finding: FindingState = {
  commentId: 9,
  file: "src/a.ts",
  id,
  level: "suggestion",
  line: 2,
  status: "open",
  title: "Orders vanish",
};
const blocker: FindingState = { ...finding, level: "blocking" };
const state: Partial<ReviewState> = {
  findings: [finding],
  verdict: {
    lane: "slow",
    laneReason: "It changes how orders are stored.",
    owners: ["sam"],
  },
};
const comment = (commentId: number, login: string, body: string) => ({
  author: { __typename: login === "qa-wolf" ? "Bot" : "User", login },
  body,
  createdAt: "2026-12-22T00:00:00Z",
  fullDatabaseId: String(commentId),
});
const thread = (...replies: ReturnType<typeof comment>[]) =>
  threadsWith([
    {
      comments: {
        nodes: [
          comment(9, "qa-wolf", `${findingMarkerOf(id)}\nThey do.`),
          ...replies,
        ],
      },
      id: "T9",
      isResolved: false,
      line: 2,
      path: "src/a.ts",
    },
  ]);
const compared = {
  body: {
    data: {
      repository: {
        before0: { entries: [{ mode: 0o100644, name: "a.ts", oid: "one" }] },
        now0: { entries: [{ mode: 0o100644, name: "a.ts", oid: "two" }] },
      },
    },
  },
};

async function mergeNewerBase(files: Record<string, string>) {
  const made = await makeReviewedPullRequest(await tmp.makeTmpDir());
  const { forkPoint, git, repository, reviewPush } = made;
  await git("checkout", "-q", "-b", "newer-main", forkPoint);
  const mergeBase = await repository.commit(files);
  await git("checkout", "-q", "main");
  await git("merge", "-q", "--no-edit", "newer-main");
  return (options: Parameters<typeof reviewPush>[0] = {}) =>
    reviewPush({ compared, mergeBase, state, threads: thread(), ...options });
}
const elsewhere = { "src/other.ts": "theirs\n" };

describe("a push that changes nothing in the pull request", () => {
  it("keeps the last result, and starts no agent", async () => {
    const review = await mergeNewerBase(elsewhere);
    const { output, prompt, read, result } = await review();
    expect(result).toBeUndefined();
    expect(prompt).toBe("");
    expect(output).toMatch(/^run<<.+\ntrue$/m);
    expect(output).not.toMatch(/^(agent|model)<</m);
    const parsed = parseReviewResult((await read("result.json")) ?? "");
    expect(parsed).toMatchObject({
      leftOut: [],
      result: { ...state.verdict, findings: [] },
      type: "valid",
    });
  });

  it("keeps it for a push without changes, with a blocking finding open", async () => {
    const made = await makeReviewedPullRequest(await tmp.makeTmpDir());
    await made.repository.commit({});
    const { prompt } = await made.reviewPush({
      compared,
      state: { ...state, findings: [blocker] },
      threads: thread(),
    });
    expect(prompt).toBe("");
  });

  it("keeps it when every reply to an open finding has its answer", async () => {
    const review = await mergeNewerBase(elsewhere);
    const threads = thread(
      comment(10, "sam", "They come back."),
      comment(11, "qa-wolf", `${answerMarkerOf(10, "hold")}\nThey don't.`),
    );
    expect((await review({ threads })).prompt).toBe("");
  });

  it.each([
    [
      "a reply waits for an answer",
      { threads: thread(comment(10, "sam", "They come back.")) },
    ],
    [
      "the base branch may have fixed a blocking finding",
      { state: { ...state, findings: [blocker] } },
    ],
    ["someone runs it again", { env: { GITHUB_RUN_ATTEMPT: "2" } }],
    [
      "the last run left no result",
      { state: { ...state, verdict: undefined } },
    ],
    ["the team wrote its own step", { workflow: workflowFor("custom") }],
    [
      "the workflow starts the agent on every run",
      {
        workflow: workflowFor("codex").replaceAll(
          "outputs.agent == 'codex'",
          "outputs.run == 'true'",
        ),
      },
    ],
  ])("gets a second look when %s", async (_, options) => {
    const review = await mergeNewerBase(elsewhere);
    const { prompt, read } = await review(options);
    expect(prompt).toContain("# Look again at");
    expect(await read("result.json")).toBeUndefined();
  });

  it("gets a second look when the base branch changed one of its files", async () => {
    const review = await mergeNewerBase({ "src/a.ts": "retry\none\ntwo\n" });
    const { prompt } = await review();
    expect(prompt).toContain("# Look again at");
    expect(prompt).toContain("## How to review");
  });

  it("gets a second look at a new commit of a submodule that git ignores", async () => {
    const made = await makeReviewedPullRequest(await tmp.makeTmpDir());
    const { first, git, repository, reviewPush } = made;
    const ignoring = ["config", "diff.ignoreSubmodules", "all"];
    await runGit(repository.checkout, ...ignoring);
    const link = `160000,${first},lib`;
    await git("update-index", "--add", "--cacheinfo", link);
    await git("commit", "-q", "-m", "move the submodule");
    const { since } = await reviewPush({ state: { verdict: state.verdict } });
    expect(since).toContain(`+Subproject commit ${first}`);
  });

  it("gets a second look when one of its files is now part of the base branch", async () => {
    const made = await makeReviewedPullRequest(await tmp.makeTmpDir());
    const { forkPoint, git, repository, reviewPush } = made;
    const reviewedCommit = await repository.commit({ "docs/a.md": "how\n" });
    await git("checkout", "-q", "-b", "newer-main", forkPoint);
    const absorbed = { "src/a.ts": "one\n2\n", ...elsewhere };
    const mergeBase = await repository.commit(absorbed);
    await git("checkout", "-q", "main");
    await git("merge", "-q", "--no-edit", "newer-main");
    const { prompt, since } = await reviewPush({
      files: ["docs/a.md"],
      mergeBase,
      state: { reviewedCommit, verdict: state.verdict },
    });
    expect(prompt).toContain("# Look again at");
    expect(since).toContain("- src/a.ts");
  });
});
