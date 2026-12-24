import { describe, expect, it } from "bun:test";

import { chooseComments, type Comments, readComments } from "./comments.js";

const skillWith = (line: string) =>
  `---\nname: code-review\nmetadata:\n  ${line}\n---\n# Rules\n`;

describe("readComments", () => {
  it.each<[string, Comments | "unknown"]>([
    ['comments: "all"', "all"],
    ["comments: Blocking # only what stops a merge", "blocking"],
    ["comments: bugs", "bugs"],
    ["model: none", "bugs"],
    ["comments: few", "unknown"],
  ])("reads %s as %s", (line, expected) => {
    expect(readComments(skillWith(line))).toBe(expected);
  });

  it("leaves nitpicks out when the setting has a typo", () => {
    expect(chooseComments(skillWith("comments: al"))).toBe("bugs");
  });
});
