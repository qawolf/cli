import { describe, expect, it } from "bun:test";

import { makeFakeGitHub } from "~/shell/github/fakeGitHub.testUtils.js";

import { commitOnBranch } from "./commitOnBranch.js";

const change = {
  branch: "fix-cart",
  expectedHead: "abc",
  files: [{ content: "naïve\n", path: "src/cart.ts" }],
  message: { body: "Finding 1a2b", headline: "Fix the cart total" },
  repository: "acme/shop",
};

describe("commitOnBranch", () => {
  it("writes every file in one commit, only on top of the reviewed one", async () => {
    const { client, writes } = makeFakeGitHub({
      "POST /graphql": {
        body: { data: { createCommitOnBranch: { commit: { oid: "def" } } } },
      },
    });

    expect(await commitOnBranch({ ...change, github: client })).toEqual({
      commit: "def",
      type: "committed",
    });
    expect(writes()[0]?.body).toMatchObject({
      variables: {
        input: {
          branch: {
            branchName: "fix-cart",
            repositoryNameWithOwner: "acme/shop",
          },
          expectedHeadOid: "abc",
          fileChanges: {
            additions: [{ contents: "bmHDr3ZlCg==", path: "src/cart.ts" }],
          },
        },
      },
    });
  });

  it("says why when the branch has moved on", async () => {
    const { client } = makeFakeGitHub({
      "POST /graphql": {
        body: { errors: [{ message: "Expected branch to point to abc" }] },
      },
    });

    expect(await commitOnBranch({ ...change, github: client })).toEqual({
      message: "Expected branch to point to abc",
      status: 200,
      type: "failed",
    });
  });
});
