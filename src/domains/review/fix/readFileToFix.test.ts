import { describe, expect, it } from "bun:test";

import { makeFakeGitHub } from "~/shell/github/fakeGitHub.testUtils.js";

import { readFileToFix } from "./readFileToFix.js";

const textFile = {
  mode: 33_188,
  object: { isBinary: false, isTruncated: false, text: "one\n" },
};

async function read(file: unknown) {
  const { client } = makeFakeGitHub({
    "POST /graphql": {
      body: { data: { repository: { object: { file } } } },
    },
  });
  return readFileToFix({
    commit: "abc",
    github: client,
    path: "src/cart.ts",
    repository: "acme/shop",
  });
}

describe("readFileToFix", () => {
  it("reads a normal text file", async () => {
    expect(await read(textFile)).toEqual({ content: "one\n", type: "read" });
  });

  it("leaves alone what can't be written back as it was", async () => {
    const symlink = { ...textFile, mode: 40_960 };
    const executable = { ...textFile, mode: 33_261 };
    const binary = { ...textFile, object: { isBinary: true } };
    const large = {
      ...textFile,
      object: { ...textFile.object, isTruncated: true },
    };
    for (const file of [symlink, executable, binary, large, undefined])
      expect((await read(file)).type).toBe("not-fixable");
  });
});
