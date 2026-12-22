import { describe, expect, it } from "bun:test";

import { summaryMarker } from "~/core/review/render/markers.js";
import { emptyReviewState, renderStateBlock } from "~/core/review/state.js";
import { makeFakeGitHub } from "~/shell/github/fakeGitHub.testUtils.js";

import { readChangedFiles } from "./readChangedFiles.js";
import { readPeoplesComments, readWhoCanPush } from "./readPeople.js";
import { readPullRequest } from "./readPullRequest.js";
import { readReviewThreads } from "./readReviewThreads.js";
import { readSummary } from "./readSummary.js";

const base = "/repos/acme/shop";
const refOf = (handlers: Parameters<typeof makeFakeGitHub>[0]) => ({
  github: makeFakeGitHub(handlers).client,
  number: 12,
  repository: "acme/shop",
});
/** GitHub sends nulls, which our own code has no literal for. */
const json = (text: string): unknown => JSON.parse(text);

const pullRequest = {
  additions: 3,
  auto_merge: { merge_method: "squash" },
  base: { ref: "main", sha: "b1" },
  body: json("null"),
  deletions: 1,
  draft: false,
  head: { ref: "fix", repo: { full_name: "Acme/shop" }, sha: "h1" },
  labels: [{ name: "fast lane" }],
  merged: false,
  number: 12,
  state: "open",
  title: "Fix it",
  user: { login: "sam" },
};

describe("readPullRequest", () => {
  it("reads an empty description, auto-merge and a branch of this repository", async () => {
    const ref = refOf({ [`GET ${base}/pulls/12`]: { body: pullRequest } });
    expect(await readPullRequest(ref)).toMatchObject({
      data: {
        body: "",
        hasHeadInThisRepository: true,
        isAutoMergeOn: true,
        labels: ["fast lane"],
      },
      type: "ok",
    });
  });

  it("treats a deleted fork as a fork", async () => {
    const head = { ...pullRequest.head, repo: json("null") };
    const body = { ...pullRequest, auto_merge: json("null"), head };
    const ref = refOf({ [`GET ${base}/pulls/12`]: { body } });
    expect(await readPullRequest(ref)).toMatchObject({
      data: { hasHeadInThisRepository: false, isAutoMergeOn: false },
    });
  });
});

describe("readChangedFiles", () => {
  it("says when GitHub stopped at its limit", async () => {
    const file = { additions: 1, deletions: 0, filename: "a", status: "added" };
    const page = Array.from({ length: 100 }, () => file);
    const path = `GET ${base}/pulls/12/files`;
    const all = await readChangedFiles(refOf({ [path]: { body: page } }));
    expect(all).toMatchObject({ data: { isCut: true } });
    const one = await readChangedFiles(refOf({ [path]: { body: [file] } }));
    expect(one).toMatchObject({ data: { isCut: false } });
  });
});

describe("readReviewThreads", () => {
  it("reads every page, and gives a bot the login that REST uses", async () => {
    const page = (id: string, cursor: string) => ({
      data: {
        repository: {
          pullRequest: {
            reviewThreads: {
              nodes: [
                {
                  comments: {
                    nodes: [
                      {
                        author: { __typename: "Bot", login: "qa-wolf" },
                        body: "Broken",
                        createdAt: "2026-12-22T00:00:00Z",
                        fullDatabaseId: "3000000001",
                      },
                      {
                        author: json("null"),
                        body: "No",
                        createdAt: "2026-12-22T00:00:00Z",
                        fullDatabaseId: "3000000002",
                      },
                    ],
                  },
                  id,
                  isResolved: false,
                  line: json("null"),
                  path: "a.ts",
                },
              ],
              pageInfo: {
                endCursor: cursor || json("null"),
                hasNextPage: cursor !== "",
              },
            },
          },
        },
      },
    });
    const ref = refOf({
      "POST /graphql": ({ body }) => ({
        body: JSON.stringify(body).includes('"after":"c1"')
          ? page("T2", "")
          : page("T1", "c1"),
      }),
    });
    const answer = await readReviewThreads(ref);
    if (answer.type === "failed") throw new Error(answer.message);
    expect(answer.data.map(({ id }) => id)).toEqual(["T1", "T2"]);
    expect(answer.data[0]?.comments).toMatchObject([
      { authorLogin: "qa-wolf[bot]", authorType: "bot", id: 3_000_000_001 },
      { authorLogin: "ghost", authorType: "person" },
    ]);
  });
});

describe("readSummary", () => {
  const comment = (
    id: number,
    login: string,
    type: string,
    commit: string,
  ) => ({
    body: `${summaryMarker}\n${renderStateBlock({ ...emptyReviewState, reviewedCommit: commit })}`,
    id,
    user: { login, type },
  });
  const read = (body: unknown[]) =>
    readSummary(refOf({ [`GET ${base}/issues/12/comments`]: { body } }));

  it("never believes a state that someone else posted", async () => {
    const forged = [
      comment(1, "mallory", "User", "x"),
      comment(2, "other-app[bot]", "Bot", "x"),
    ];
    expect(await read(forged)).toEqual({ data: undefined, type: "ok" });
  });

  it("believes the app before github-actions, which any workflow can post as", async () => {
    const answer = await read([
      comment(1, "qa-wolf[bot]", "Bot", "ours"),
      comment(2, "github-actions[bot]", "Bot", "forged"),
      comment(3, "mallory", "User", "forged"),
    ]);
    expect(answer).toMatchObject({
      data: { commentId: 1, state: { reviewedCommit: "ours" } },
    });
  });

  it("ignores a comment of another workflow that quotes ours", async () => {
    const quote = comment(2, "github-actions[bot]", "Bot", "x");
    expect(await read([{ ...quote, body: `> ${quote.body}` }])).toEqual({
      data: undefined,
      type: "ok",
    });
  });
});

describe("people", () => {
  it("counts only those who can push", async () => {
    const permission = (value: string) => ({ body: { permission: value } });
    const answer = await readWhoCanPush({
      ...refOf({
        [`GET ${base}/collaborators/reader/permission`]: permission("read"),
        [`GET ${base}/collaborators/writer/permission`]: permission("write"),
      }),
      logins: ["reader", "writer", "gone"],
    });
    expect(answer).toEqual({ data: new Set(["writer"]), type: "ok" });
  });

  it("fails rather than ignoring everyone when GitHub refuses the question", async () => {
    const refused = { body: { message: "No access" }, status: 403 };
    const ref = refOf({ [`GET ${base}/collaborators/a/permission`]: refused });
    const answer = await readWhoCanPush({ ...ref, logins: ["a"] });
    expect(answer.type).toBe("failed");
  });

  it("leaves out bots and reviews with no words", async () => {
    const said = (login: string, type: string, body: string) => ({
      body,
      user: { login, type },
    });
    const ref = refOf({
      [`GET ${base}/issues/12/comments`]: {
        body: [said("ci[bot]", "Bot", "Deployed")],
      },
      [`GET ${base}/pulls/12/reviews`]: {
        body: [said("ana", "User", ""), said("ana", "User", "Docs are old")],
      },
    });
    expect(await readPeoplesComments(ref)).toEqual({
      data: [{ authorLogin: "ana", body: "Docs are old" }],
      type: "ok",
    });
  });
});
