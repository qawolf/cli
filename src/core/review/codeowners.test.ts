import { describe, expect, it } from "bun:test";

import { ownersOf, parseCodeowners, rankOwners } from "./codeowners.js";

const owners = (file: string, path: string) =>
  ownersOf(parseCodeowners(file), path);

describe("ownersOf", () => {
  it.each([
    ["* @a", "src/x.ts", ["a"]],
    ["* @a\n*.ts @b", "src/deep/x.ts", ["b"]],
    ["*.ts @b\n* @a", "src/x.ts", ["a"]],
    ["/docs/ @a", "docs/deep/x.md", ["a"]],
    ["/docs/ @a", "src/docs/x.md", []],
    ["docs/ @a", "src/docs/x.md", ["a"]],
    ["docs/* @a", "docs/x.md", ["a"]],
    ["docs/* @a", "docs/deep/x.md", []],
    ["/src/results @a", "src/results/save.ts", ["a"]],
    ["/src/results @a", "src/results2/save.ts", []],
    ["**/logs @a", "build/logs/today.txt", ["a"]],
    ["/src/**/test.ts @a", "src/test.ts", ["a"]],
    ["/src/**/test.ts @a", "src/a/b/test.ts", ["a"]],
    ["/my\\ docs/ @a", "my docs/x.md", ["a"]],
    ["/a.b @a", "aXb", []],
    ["* @a # @b looks after it", "x", ["a"]],
    ["* @acme/billing-team dev@acme.example", "x", ["acme/billing-team"]],
    ["* @a\n/vendor/", "vendor/x.js", []],
    ["# * @b\n\n[Section] @c\n^[Optional][2]\n* @a", "x", ["a"]],
  ])("%j gives %s to %j", (file, path, expected) => {
    expect(owners(file, path)).toEqual(expected);
  });
});

describe("rankOwners", () => {
  it("puts whoever owns the most changed files first", () => {
    const rules = parseCodeowners("*.md @docs\n*.ts @code @lead");
    expect(rankOwners(rules, ["a.md", "b.ts", "c.ts"])).toEqual([
      "code",
      "lead",
      "docs",
    ]);
  });
});
