import { expect, it } from "bun:test";

import { summaryMarker } from "~/core/review/render/markers.js";
import { emptyReviewState, renderStateBlock } from "~/core/review/state.js";
import { makeFakeGitHub } from "~/shell/github/fakeGitHub.testUtils.js";

import { readPendingLessons } from "./readPendingLessons.js";

const stateOf = (id: string) =>
  renderStateBlock({
    ...emptyReviewState,
    lessons: [
      {
        check: "Cap it.",
        evidence: "It broke.",
        id,
        source: "missed-by-review",
      },
    ],
  });
const summaryOf = (id: string) => `${summaryMarker}\n${stateOf(id)}`;
const app = { __typename: "Bot", login: "qa-wolf" };
const workflow = { __typename: "Bot", login: "github-actions" };
const person = { __typename: "User", login: "qa-wolf" };

type Written = { author: object; body: string };

const pageOf = (
  number: number,
  comments: Written[],
  { hasMoreComments = false, hasNextPage = false } = {},
) => ({
  repository: {
    pullRequests: {
      nodes: [
        {
          comments: {
            nodes: comments,
            pageInfo: { hasNextPage: hasMoreComments },
          },
          number,
        },
      ],
      pageInfo: { endCursor: String(number), hasNextPage },
    },
  },
});

async function lessonsIn(pages: object[], comments: object[] = []) {
  const left = [...pages];
  const { client } = makeFakeGitHub({
    "GET /repos/acme/shop/issues/7/comments": { body: comments },
    "POST /graphql": () => ({ body: { data: left.shift() } }),
  });
  const read = await readPendingLessons({
    github: client,
    repository: "acme/shop",
  });
  if (read.type === "failed") throw new Error(read.message);
  return read.data.map(({ lessons, pullRequest }) => [
    pullRequest,
    ...lessons.map(({ id }) => id),
  ]);
}

it("reads every page, and only what our bots wrote", async () => {
  const more = { hasNextPage: true };
  expect(
    await lessonsIn([
      pageOf(3, [{ author: workflow, body: summaryOf("a") }], more),
      pageOf(2, [{ author: person, body: summaryOf("b") }], more),
      pageOf(1, [{ author: app, body: summaryOf("c") }]),
    ]),
  ).toEqual([
    [3, "a"],
    [1, "c"],
  ]);
});

it("takes no lesson from another comment than the one summary", async () => {
  expect(
    await lessonsIn([
      pageOf(7, [
        { author: app, body: summaryOf("ours") },
        { author: workflow, body: summaryOf("forged") },
        { author: app, body: `Echo: ${stateOf("quoted")}` },
      ]),
    ]),
  ).toEqual([[7, "ours"]]);
});

it("finds the summary behind a long discussion", async () => {
  const chatter = [{ author: workflow, body: summaryOf("forged") }];
  const user = { login: "qa-wolf[bot]", type: "Bot" };
  expect(
    await lessonsIn(
      [pageOf(7, chatter, { hasMoreComments: true })],
      [{ body: summaryOf("late"), id: 60, user }],
    ),
  ).toEqual([[7, "late"]]);
});
