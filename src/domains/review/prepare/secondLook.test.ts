import { afterEach, describe, expect, it } from "bun:test";

import type { FindingState } from "~/core/review/state.js";
import { makeTmpDirTracker } from "~/shell/tmpDir.testUtils.js";

import { makeReviewedPullRequest } from "./push.testUtils.js";

const tmp = makeTmpDirTracker("qawolf-second-look-");
afterEach(() => tmp.cleanup());
const setUp = async () => makeReviewedPullRequest(await tmp.makeTmpDir());

const full = "# Review pull request";
const second = "# Look again at";

describe("what a push since the last review leads to", () => {
  it("is a second look at only what changed, however much that is", async () => {
    const { repository, reviewPush } = await setUp();
    const added = Array.from({ length: 900 }, (_, index) => `new ${index}`);
    await repository.commit({ "src/a.ts": `one\n2\n${added.join("\n")}\n` });
    const { prompt, since } = await reviewPush();
    expect(prompt).toContain(second);
    expect(since).toContain("+new 899");
    expect(since).not.toContain("+2\n");
  });

  it("leaves out what a merge of the base branch brought to other files", async () => {
    const { forkPoint, git, repository, reviewPush } = await setUp();
    await git("checkout", "-q", "-b", "newer-main", forkPoint);
    const mergeBase = await repository.commit({ "src/other.ts": "theirs\n" });
    await git("checkout", "-q", "main");
    await git("merge", "-q", "--no-edit", "newer-main");
    const { prompt, since } = await reviewPush({ mergeBase });
    expect(prompt).toContain(second);
    expect(since).toContain("Nothing changed in this pull request");
  });

  it("names the files that a merge of the base branch changed too", async () => {
    const { forkPoint, git, repository, reviewPush } = await setUp();
    await git("checkout", "-q", "-b", "newer-main", forkPoint);
    const mergeBase = await repository.commit({
      "src/a.ts": "retry\none\ntwo\n",
      "src/other.ts": "theirs\n",
    });
    await git("checkout", "-q", "main");
    await git("merge", "-q", "--no-edit", "newer-main");
    const { since } = await reviewPush({ mergeBase });
    expect(since).toContain("- src/a.ts");
    expect(since).not.toMatch(/retry|other/);
  });

  it.each([
    ["that git could merge", "retry\none\ntwo\n"],
    ["in a conflict", "one\nretry\n"],
  ])("shows what a merge threw away %s", async (_, theirs) => {
    const { forkPoint, git, repository, reviewPush } = await setUp();
    await git("checkout", "-q", "-b", "newer-main", forkPoint);
    const mergeBase = await repository.commit({ "src/a.ts": theirs });
    await git("checkout", "-q", "main");
    await git("merge", "-q", "--no-edit", "-s", "ours", "newer-main");
    const { prompt, since } = await reviewPush({ mergeBase });
    expect(prompt).toContain(second);
    expect(since).toContain("-retry");
  });

  it("shows only the pull request's own changes after a rebase", async () => {
    const { forkPoint, git, repository, reviewPush } = await setUp();
    await git("checkout", "-q", "-B", "main", forkPoint);
    const mergeBase = await repository.commit({ "src/other.ts": "theirs\n" });
    await repository.commit({ "src/a.ts": "one\n2\nrebased\n" });
    const { prompt, since } = await reviewPush({ mergeBase });
    expect(prompt).toContain(second);
    expect(since).toContain("+rebased");
    expect(since).not.toContain("theirs");
  });

  it.each([
    ["shorter for 50 changed lines", "new line\n".repeat(48), true],
    ["thorough for 51 changed lines", "new line\n".repeat(49), false],
    ["thorough for a file without lines", "\0", false],
  ])("is %s", async (_, content, isShorter) => {
    const { repository, reviewPush } = await setUp();
    await repository.commit({ "src/a.ts": content });
    const { prompt } = await reviewPush();
    expect(prompt).toContain(second);
    expect(prompt.includes("## How to review")).toBe(!isShorter);
  });

  it("shows a file that the push took back out", async () => {
    const { forkPoint, git, repository, reviewPush } = await setUp();
    const reviewedCommit = await repository.commit({ "src/b.ts": "extra\n" });
    await repository.pushPullRequest();
    await git("reset", "-q", "--hard", forkPoint);
    await repository.commit({ "src/a.ts": "one\n2\n" });
    const { prompt, since } = await reviewPush({ state: { reviewedCommit } });
    expect(prompt).toContain(second);
    expect(since).toContain("-extra");
  });

  it.each([
    ["GitHub no longer has the reviewed commit", "a".repeat(40)],
    ["someone put an option for git in its place", "--output=stolen"],
  ])("is a full review when %s", async (_, reviewedCommit) => {
    const { repository, reviewPush } = await setUp();
    await repository.commit({ "src/a.ts": "one\n2\n3\n" });
    const { prompt } = await reviewPush({ state: { reviewedCommit } });
    expect(prompt).toContain(full);
  });

  it("is a full review when the push is too long to read in one go", async () => {
    const { repository, reviewPush } = await setUp();
    await repository.commit({ "src/a.ts": "a long line\n".repeat(20_000) });
    expect((await reviewPush()).prompt).toContain(full);
  });

  it("is a full review when the pull request also changed its base branch", async () => {
    const { repository, reviewPush } = await setUp();
    await repository.commit({ "src/a.ts": "one\n2\n3\n" });
    const state = { reviewedBaseBranch: "next" };
    expect((await reviewPush({ state })).prompt).toContain(full);
  });

  it("is a full review when GitHub cut the list of changed files", async () => {
    const { repository, reviewPush } = await setUp();
    await repository.commit({ "src/a.ts": "one\n2\n3\n" });
    const files = Array.from({ length: 3000 }, (_, index) => `${index}.ts`);
    expect((await reviewPush({ files })).prompt).toContain(full);
  });
});

describe("a push to a pull request with an open finding", () => {
  const finding: FindingState = {
    commentId: 9,
    file: "src/merged.ts",
    id: "3f2a9c01b7de",
    level: "blocking",
    line: 1,
    status: "open",
    title: "The total is wrong",
  };
  const folders = (oid: string) => {
    const folder = (one: string) => ({
      entries: [{ mode: 0o100644, name: "merged.ts", oid: one }],
    });
    const repository = { before0: folder("one"), now0: folder(oid) };
    return { body: { data: { repository } } };
  };
  const refused = { body: { errors: [{ message: "Timed out" }] } };

  it.each([
    ["a second look without it", "is the base branch's now", folders("one")],
    ["a second look at it", "still differs", folders("two")],
    ["a full review with it", "can't be compared", refused],
  ])("is %s when its file %s", async (expected, _, compared) => {
    const { repository, reviewPush } = await setUp();
    await repository.commit({ "src/a.ts": "one\n2\n3\n" });
    const state = { findings: [finding] };
    const { prompt } = await reviewPush({ compared, state });
    expect(prompt).toContain(expected.includes("second") ? second : full);
    expect(prompt.includes("open-findings.json")).toBe(
      !expected.includes("without"),
    );
  });
});
