import { describe, expect, it } from "bun:test";

import { makeFakeGitHub } from "~/shell/github/fakeGitHub.testUtils.js";

import { prepareFixes, type WantedFix } from "./prepareFixes.js";

const code: Record<string, string> = {
  ".claude/settings.json": "{}\n",
  ".github/workflows/ci.yml": "on: push\n",
  "AGENTS.md": "Rules\n",
  "bun.lock": "a\n",
  "db/add.sql": "select 1;\n",
  "src/a.ts": "one\ntwo\nthree\n",
  "src/b.ts": "one\n",
};
const edit = (file: string, line = 1, replacement = "new") => ({
  endLine: line,
  file,
  replacement,
  startLine: line,
});
const fix = (id: string, ...edits: WantedFix["edits"]): WantedFix => ({
  edits,
  id,
  summary: `Fix ${id}`,
  title: id,
});

async function prepare(...wanted: WantedFix[]) {
  const { client, writes } = makeFakeGitHub({
    "POST /graphql": ({ body }) => {
      const { path } = (body as { variables: { path: string } }).variables;
      // GitHub finds a file by an untidy path too.
      const text = code[path.replace("//", "/").replace(/^\.\/(?=\.)/, "")];
      const object = { isBinary: false, text };
      const file = text === undefined ? undefined : { mode: 0o100644, object };
      return { body: { data: { repository: { object: { file } } } } };
    },
  });
  const prepared = await prepareFixes(
    {
      commit: "abc",
      github: client,
      onlyPeopleChange: ["*.sql"],
      repository: "acme/shop",
    },
    wanted,
  );
  return {
    ...prepared,
    fixed: prepared.fixes.map(({ id }) => id),
    reads: writes().length,
  };
}

describe("prepareFixes", () => {
  it("puts the edits of every finding in one version of each file", async () => {
    const { files, fixed, reads } = await prepare(
      fix("first", edit("src/a.ts", 1), edit("src/b.ts")),
      fix("second", edit("src/a.ts", 3)),
    );
    expect(fixed).toEqual(["first", "second"]);
    expect(files).toEqual([
      { content: "new\ntwo\nnew\n", path: "src/a.ts" },
      { content: "new\n", path: "src/b.ts" },
    ]);
    expect(reads).toBe(2);
  });

  it("leaves out a finding that can't be fixed whole, and keeps the others", async () => {
    const { files, fixed, leftOut } = await prepare(
      fix("half", edit("src/b.ts"), edit("src/gone.ts")),
      fix("first", edit("src/a.ts", 2)),
      fix("overlaps", edit("src/a.ts", 2, "other")),
      fix("changes nothing", edit("src/a.ts", 1, "one")),
    );
    expect(fixed).toEqual(["first"]);
    expect(files).toEqual([{ content: "one\nnew\nthree\n", path: "src/a.ts" }]);
    expect(leftOut.map(({ id }) => id)).toEqual([
      "half",
      "overlaps",
      "changes nothing",
    ]);
  });

  it.each([
    ".github/workflows/ci.yml",
    ".github//workflows/ci.yml",
    "./.github/workflows/ci.yml",
    "AGENTS.md",
    ".claude/settings.json",
    "db/add.sql",
    "bun.lock",
  ])("never touches %s", async (path) => {
    const { files, fixed } = await prepare(
      fix("sneaky", edit("src/a.ts"), edit(path)),
    );
    expect([files, fixed]).toEqual([[], []]);
  });
});
