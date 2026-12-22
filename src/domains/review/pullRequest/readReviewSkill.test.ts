import { describe, expect, it } from "bun:test";

import { makeFakeGitHub } from "~/shell/github/fakeGitHub.testUtils.js";

import { answerObjects, type FakeTree } from "./fakeTree.testUtils.js";
import { readReviewSkill } from "./readReviewSkill.js";

const path = ".agents/skills/code-review/SKILL.md";

async function readFrom(tree: FakeTree, commit?: string) {
  const github = makeFakeGitHub({
    "POST /graphql": ({ body }) => {
      const { variables } = body as { variables: Record<string, unknown> };
      return { body: { data: { repository: answerObjects(tree, variables) } } };
    },
  });
  const answer = await readReviewSkill({
    ...(commit === undefined ? {} : { commit }),
    github: github.client,
    repository: "acme/shop",
  });
  return { answer, calls: github.calls };
}

describe("readReviewSkill", () => {
  it("reads an ordinary skill with one call, from the default branch", async () => {
    const { answer, calls } = await readFrom({ [path]: "# Review" });
    expect(answer).toEqual({
      data: { links: [], path, text: "# Review" },
      type: "ok",
    });
    expect(calls).toHaveLength(1);
    expect(JSON.stringify(calls[0]?.body)).toContain(`"HEAD:${path}"`);
  });

  it("reads from the commit it is given", async () => {
    const { calls } = await readFrom({ [path]: "# Review" }, "abc");
    expect(JSON.stringify(calls[0]?.body)).toContain(`"abc:${path}"`);
  });

  it.each([
    [
      "the skill's folder",
      {
        ".agents/ours/code-review/SKILL.md": "# Ours",
        ".agents/skills/code-review": {
          link: "../../.agents/ours/code-review/",
        },
      },
      ".agents/ours/code-review/SKILL.md",
      [".agents/skills/code-review"],
    ],
    [
      "the folder with every skill",
      {
        ".agents/skills": { link: "../.claude/skills" },
        ".claude/skills/code-review/SKILL.md": "# Ours",
      },
      ".claude/skills/code-review/SKILL.md",
      [".agents/skills"],
    ],
    [
      "the file",
      {
        ".agents/skills/code-review/SKILL.md": { link: "../../../REVIEW.md" },
        "REVIEW.md": "# Ours",
      },
      "REVIEW.md",
      [path],
    ],
    [
      "a link to a link",
      {
        ".agents/skills/code-review": { link: "../first" },
        ".agents/first": { link: "../second" },
        "second/SKILL.md": "# Ours",
      },
      "second/SKILL.md",
      [".agents/skills/code-review", ".agents/first"],
    ],
  ])("follows %s", async (_, tree, realPath, links) => {
    const { answer } = await readFrom(tree as FakeTree);
    expect(answer).toEqual({
      data: { links, path: realPath, text: "# Ours" },
      type: "ok",
    });
  });

  it.each([
    ["there is none", {}],
    [
      "a link leaves the repository",
      { ".agents/skills": { link: "../../else" } },
    ],
    ["a link is absolute", { ".agents/skills": { link: "/etc" } }],
    ["a link leads nowhere", { ".agents/skills": { link: "../gone" } }],
    [
      "links go in a circle",
      {
        ".agents/skills": { link: "../other" },
        other: { link: ".agents/skills" },
      },
    ],
  ])("finds nothing when %s", async (_, tree) => {
    const { answer } = await readFrom(tree as FakeTree);
    expect(answer).toEqual({ data: undefined, type: "ok" });
  });

  it("says when GitHub doesn't answer", async () => {
    const { client } = makeFakeGitHub({});
    const answer = await readReviewSkill({
      github: client,
      repository: "acme/shop",
    });
    expect(answer.type).toBe("failed");
  });
});
