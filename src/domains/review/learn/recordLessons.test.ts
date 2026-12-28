import { describe, expect, it } from "bun:test";

import { lessonIdOf } from "~/core/review/learn/lessons.js";
import { readStateBlock } from "~/core/review/state.js";

import { makeLearnRepository } from "./learnRepository.testUtils.js";
import { recordLessons } from "./recordLessons.js";

const source = "missed-by-review";
const lessonOf = (check: string) => ({
  check,
  evidence: "The job failed.",
  id: lessonIdOf(check),
  source: source as typeof source,
});
const rule = lessonOf("Check rate limits.");
const branch = `qawolf/review-lesson-${rule.id}`;
const refused = {
  body: {
    message:
      "GitHub Actions is not permitted to create or approve pull requests.",
  },
  status: 403,
};

function record(
  { client }: ReturnType<typeof makeLearnRepository>,
  lessons = [
    {
      check: "Mind the limits",
      evidence: "Again.",
      lessonId: rule.id,
      source: rule.source,
    },
  ],
  workflow = client,
) {
  return recordLessons({
    pullRequest: 9,
    repository: "acme/shop",
    result: { lessons, version: 1 },
    reviewGitHub: client,
    workflowGitHub: workflow,
  });
}

describe("recordLessons", () => {
  it("keeps a new lesson on the pull request, and asks nobody yet", async () => {
    const github = makeLearnRepository({ taught: [[rule]] });
    expect(await record(github)).toEqual({
      recorded: 1,
      rules: [],
      type: "done",
    });
    expect(readStateBlock(github.repository.summary)?.lessons).toEqual([
      { ...rule, evidence: "Again." },
    ]);
    expect(github.repository.labels).toEqual(["review lesson"]);
  });

  it("says what its label means when it makes the label", async () => {
    const github = makeLearnRepository({ taught: [[rule]] });
    await record(github);
    const made = github
      .writes()
      .find(({ path }) => path === "/repos/acme/shop/labels");
    expect(made?.body).toEqual({
      color: "8250df",
      description: "The code review learned from the answers on it",
      name: "review lesson",
    });
  });

  it("opens one pull request at the third vote, and a second run changes nothing", async () => {
    const github = makeLearnRepository({ taught: [[rule], [rule]] });
    expect(await record(github)).toMatchObject({
      rules: [{ type: "opened", url: "https://github.com/acme/shop/pull/10" }],
    });
    expect(github.repository.skillFiles).toEqual([
      "# Review\n\n## Learned from our pull requests\n\n- Check rate limits.\n",
    ]);

    const writes = github
      .writes()
      .filter(({ path }) => path !== "/graphql").length;
    expect(await record(github)).toEqual({
      recorded: 0,
      rules: [],
      type: "done",
    });
    expect(
      github.writes().filter(({ path }) => path !== "/graphql"),
    ).toHaveLength(writes);
    expect(github.repository.skillFiles).toHaveLength(1);
    expect(github.repository.reviewed).toEqual(["10 on main"]);
  });

  it("says when the review of the new pull request didn't start", async () => {
    const start =
      "POST /repos/acme/shop/actions/workflows/qawolf-code-review.yml/dispatches";
    const github = makeLearnRepository({
      handlers: { [start]: refused },
      taught: [[rule], [rule]],
    });
    expect(await record(github)).toMatchObject({
      rules: [{ notReviewed: { pullRequest: 10 }, type: "opened" }],
    });
  });

  it("starts no second review when the app opened the pull request", async () => {
    const github = makeLearnRepository({ taught: [[rule], [rule]] });
    await record(github, undefined, { ...github.client });
    expect(github.repository.reviewed).toEqual([]);
  });

  it("doesn't count the same pull request twice", async () => {
    const github = makeLearnRepository({
      state: { lessons: [rule] },
      taught: [[rule]],
    });
    expect(await record(github)).toEqual({
      recorded: 0,
      rules: [],
      type: "done",
    });
  });

  it("never asks again after the team closed it, but a fork can't answer for the team", async () => {
    const github = makeLearnRepository({ taught: [[rule], [rule]] });
    github.repository.pullRequests.push({
      branch,
      isFork: true,
      state: "CLOSED",
    });
    expect(await record(github)).toMatchObject({ rules: [{ type: "opened" }] });
    for (const one of github.repository.pullRequests) one.state = "CLOSED";
    expect(await record(github)).toMatchObject({ rules: [] });
    expect(github.repository.pullRequests).toHaveLength(2);
  });

  it("waits while 5 are open, and opens it once one is decided", async () => {
    const others = ["one", "two", "three", "four", "five"].map(lessonOf);
    const taught = [others, others, [...others, rule], [rule]];
    const github = makeLearnRepository({ taught });
    github.repository.pullRequests = others.map(({ id }) => ({
      branch: `qawolf/review-lesson-${id}`,
      state: "OPEN",
    }));
    expect(await record(github)).toMatchObject({
      rules: [{ type: "waiting" }],
    });
    const [first] = github.repository.pullRequests;
    if (first) first.state = "MERGED";
    expect(await record(github, [])).toMatchObject({
      rules: [{ type: "opened" }],
    });
  });

  it("gives a link when GitHub refuses the pull request, and tries again on the same branch", async () => {
    const github = makeLearnRepository({
      handlers: { "POST /repos/acme/shop/pulls": refused },
      taught: [[rule], [rule]],
    });
    const compare = encodeURIComponent(`abc...${branch}`);
    const outcome = {
      rules: [
        {
          compareUrl: `https://github.com/acme/shop/compare/main...${branch}?expand=1`,
          reason: refused.body.message,
          type: "branch-ready",
        },
      ],
    };
    expect(await record(github)).toMatchObject(outcome);
    expect(github.repository.skillFiles).toHaveLength(1);

    const again = makeLearnRepository({
      handlers: {
        [`GET /repos/acme/shop/compare/${compare}`]: { body: { ahead_by: 1 } },
      },
      taught: [[rule], [rule]],
    });
    again.repository.branches.add(branch);
    expect(await record(again)).toMatchObject({ rules: [{ type: "opened" }] });
    expect(again.repository.skillFiles).toEqual([]);
  });

  it("finishes a branch that an earlier run left empty", async () => {
    const compare = encodeURIComponent(`abc...${branch}`);
    const github = makeLearnRepository({
      handlers: {
        [`GET /repos/acme/shop/compare/${compare}`]: { body: { ahead_by: 0 } },
        [`PATCH /repos/acme/shop/git/refs/heads/${branch}`]: {},
      },
      taught: [[rule], [rule]],
    });
    github.repository.branches.add(branch);
    expect(await record(github)).toMatchObject({ rules: [{ type: "opened" }] });
    expect(github.repository.skillFiles).toHaveLength(1);
  });

  it("adds the rule to the real file when the skill folder is a link", async () => {
    const path = ".agents/ours/code-review/SKILL.md";
    const github = makeLearnRepository({
      skill: {
        ".agents/skills/code-review": { link: "../ours/code-review" },
        [path]: "# Review\n",
      },
      taught: [[rule], [rule]],
    });
    expect(await record(github)).toMatchObject({ rules: [{ type: "opened" }] });
    expect(github.repository.skillPaths).toEqual([path]);
  });

  it("opens nothing without a skill file, and says so", async () => {
    const github = makeLearnRepository({ skill: "", taught: [[rule], [rule]] });
    const outcome = await record(github);
    expect(outcome).toMatchObject({ recorded: 1, type: "failed" });
    expect(outcome.type === "failed" && outcome.reason).toContain("SKILL.md");
    expect(github.repository.branches.size).toBe(0);
  });

  it("opens nothing on a lesson it couldn't save", async () => {
    const github = makeLearnRepository({
      handlers: { "PATCH /repos/acme/shop/issues/comments/90": refused },
      taught: [[rule], [rule]],
    });
    expect((await record(github)).type).toBe("failed");
    expect(github.repository.branches.size).toBe(0);
  });
});
