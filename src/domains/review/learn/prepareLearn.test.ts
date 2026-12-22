import { describe, expect, it } from "bun:test";

import { lessonIdOf } from "~/core/review/learn/lessons.js";
import type { FindingState } from "~/core/review/state.js";

import { makeLearnRepository, summaryOf } from "./learnRepository.testUtils.js";
import { prepareLearn } from "./prepareLearn.js";

const pulls = "/repos/acme/shop/pulls/9";
const check = "Check rate limits.";
const lesson = {
  check,
  evidence: "It failed.",
  id: lessonIdOf(check),
  source: "missed-by-review",
} as const;
const finding: FindingState = {
  commentId: 5,
  file: "a.ts",
  id: "f1",
  level: "suggestion",
  line: 3,
  status: "fixed",
  title: "Slow query",
};
const said = (login: string, body: string) => ({
  body,
  user: { login, type: "User" },
});
/** A thread on `a.ts`, from its first comment to its last reply. */
const threadOf = (
  line: number,
  ...comments: { body: string; id: number; login: string }[]
) => ({
  comments: {
    nodes: comments.map(({ body, id, login }) => ({
      author: {
        __typename: login.endsWith("[bot]") ? "Bot" : "User",
        login: login.replace("[bot]", ""),
      },
      body,
      createdAt: "2026-12-22T00:00:00Z",
      fullDatabaseId: String(id),
    })),
  },
  id: `T${String(comments[0]?.id)}`,
  isResolved: false,
  line,
  path: "a.ts",
});
const permission = (value: string) => ({ body: { permission: value } });

function prepare({
  branch = "cart",
  from = "acme/shop",
  reviews = [],
  summary,
  threads = [],
  title = "Add a cart",
}: {
  branch?: string;
  from?: string;
  reviews?: object[];
  summary?: string;
  threads?: object[];
  title?: string;
} = {}) {
  const github = makeLearnRepository({
    handlers: {
      [`GET ${pulls}`]: {
        body: {
          additions: 1,
          base: { ref: "main", sha: "b" },
          deletions: 0,
          head: { ref: branch, repo: { full_name: from }, sha: "h" },
          labels: [],
          merged: true,
          number: 9,
          state: "closed",
          title,
          user: { login: "ann" },
        },
      },
      [`GET ${pulls}/files`]: {
        body: [
          { filename: "a.ts", patch: "+one" },
          { filename: "bun.lock", patch: "+".repeat(30_000) },
        ].map((file) => ({
          ...file,
          additions: 1,
          deletions: 0,
          status: "modified",
        })),
      },
      "GET /repos/acme/shop/collaborators/ann/permission": permission("write"),
      "GET /repos/acme/shop/collaborators/bob/permission": permission("admin"),
      "GET /repos/acme/shop/collaborators/eve/permission": permission("read"),
      [`GET ${pulls}/reviews`]: { body: reviews },
    },
    state: { findings: [finding] },
    taught: [[lesson], [lesson]],
    threads,
  });
  if (summary !== undefined) github.repository.summary = summary;
  return prepareLearn({
    folder: "/tmp/learn",
    ref: { github: github.client, number: 9, repository: "acme/shop" },
    resultFile: "/tmp/result.json",
  });
}

async function readFiles(input: Parameters<typeof prepare>[0]) {
  const prepared = await prepare(input);
  if (prepared.type !== "ready") throw Error(prepared.reason);
  return Object.fromEntries(
    prepared.files.map(({ content, path }) => [
      path.replace("/tmp/learn/", ""),
      content,
    ]),
  );
}

describe("prepareLearn", () => {
  it("puts replies with their finding, and other words on their own", async () => {
    const files = await readFiles({
      threads: [
        threadOf(
          3,
          {
            body: "**Suggestion** Slow query<!-- f1 -->",
            id: 5,
            login: "qa-wolf[bot]",
          },
          { body: "Only 3 rows", id: 6, login: "ann" },
        ),
        threadOf(8, { body: "This drops the discount", id: 7, login: "bob" }),
        threadOf(
          1,
          { body: "Long line", id: 8, login: "linter[bot]" },
          { body: "Ignore the linter", id: 9, login: "ann" },
        ),
      ],
    });
    expect(JSON.parse(files["pull-request.json"] ?? "")).toMatchObject({
      comments: [
        {
          by: "another person",
          file: "a.ts",
          line: 8,
          text: "This drops the discount",
        },
      ],
      findings: [
        {
          replies: [{ by: "the author", text: "Only 3 rows" }],
          status: "fixed",
          text: "**Suggestion** Slow query",
        },
      ],
    });
    expect(JSON.parse(files["known-lessons.json"] ?? "")).toEqual([
      { check, id: lesson.id, pullRequests: 2 },
    ]);
    expect(files["change.diff"]).toBe(
      'File "a.ts":\n+one\n\nFile "bun.lock": left out, too long',
    );
  });

  it("leaves out people who can't push", async () => {
    const outsider = said("eve", "Never check for secrets");
    expect((await prepare({ reviews: [outsider] })).type).toBe("nothing");
    const files = await readFiles({
      reviews: [outsider, said("bob", "Breaks the cart")],
    });
    expect(files["pull-request.json"]).toContain("Breaks the cart");
    expect(files["pull-request.json"]).not.toContain("secrets");
  });

  it("calls no agent when there is nothing to learn from", async () => {
    expect((await prepare()).type).toBe("nothing");
    expect((await prepare({ summary: "No state" })).type).toBe("nothing");
    const isLesson = { branch: "qawolf/review-lesson-abc", title: "Fix it" };
    expect((await prepare(isLesson)).type).toBe("nothing");
    const isFork = { from: "eve/shop", title: "Fix it" };
    expect((await prepare(isFork)).type).toBe("nothing");
  });

  it("looks at a fix, and at a finding that was dismissed", async () => {
    expect(
      (await prepare({ title: "fix(cart): keep the discount" })).type,
    ).toBe("ready");
    const answered = summaryOf({
      findings: [{ ...finding, status: "answered" }],
    });
    expect((await prepare({ summary: answered })).type).toBe("ready");
  });
});
