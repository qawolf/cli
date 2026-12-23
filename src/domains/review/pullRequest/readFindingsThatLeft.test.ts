import { describe, expect, it } from "bun:test";

import type { FindingState } from "~/core/review/state.js";
import { makeFakeGitHub } from "~/shell/github/fakeGitHub.testUtils.js";

import { readFindingsThatLeft } from "./readFindingsThatLeft.js";

const finding: FindingState = {
  commentId: 9,
  file: "bin/deploy.sh",
  id: "3f2a9c01b7de",
  level: "blocking",
  line: 1,
  status: "open",
  title: "The deploy never stops",
};
const script = { mode: 0o100755, name: "deploy.sh", oid: "one" };
type Entry = typeof script;

function readWith(before: Entry[], now: Entry[], file = finding.file) {
  const folders: Record<string, { entries: Entry[] }> = {
    "base:bin": { entries: before },
    "head:bin": { entries: now },
    "base:": { entries: before },
    "head:": { entries: now },
  };
  const { client } = makeFakeGitHub({
    "POST /graphql": ({ body }) => {
      const { variables } = body as { variables: Record<string, string> };
      const repository = Object.fromEntries(
        Object.entries(variables).map(([name, value]) => [
          name,
          folders[value],
        ]),
      );
      return { body: { data: { repository } } };
    },
  });
  return readFindingsThatLeft(
    { github: client, repository: "acme/shop" },
    { findings: [{ ...finding, file }], headSha: "head", mergeBase: "base" },
  );
}

describe("readFindingsThatLeft", () => {
  it.each(["bin/deploy.sh", "deploy.sh"])(
    "finds %s when both commits have the same file",
    async (file) => {
      const answer = await readWith([script], [script], file);
      expect(answer).toEqual({ data: [{ ...finding, file }], type: "ok" });
    },
  );

  it.each([
    ["other contents", [script], [{ ...script, oid: "two" }]],
    ["another mode", [{ ...script, mode: 0o100644 }], [script]],
    ["another name", [], [{ ...script, name: "release.sh" }]],
    ["no file at the merge base", [], [script]],
    ["no file any more", [script], []],
  ])("leaves out a file with %s", async (_, before, now) => {
    expect(await readWith(before, now)).toEqual({ data: [], type: "ok" });
  });
});
