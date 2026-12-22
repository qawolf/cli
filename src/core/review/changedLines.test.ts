import { describe, expect, it } from "bun:test";

import { addedRangesOf, changedLinesOf } from "./changedLines.js";

const linesOf = (patch: string | undefined) => [...changedLinesOf(patch)];

describe("changedLinesOf", () => {
  it("counts new-file lines across several hunks, with the unchanged ones the diff shows", () => {
    const patch = [
      "@@ -1,3 +1,4 @@",
      " one",
      "-two",
      "+two!",
      "+two and a half",
      " three",
      "@@ -20,2 +21,2 @@ function later() {",
      "-old",
      "+new",
      " end",
    ].join("\n");
    expect(linesOf(patch)).toEqual([1, 2, 3, 4, 21, 22]);
    expect(addedRangesOf(patch)).toBe("2-3, 21");
  });

  it("shows only the lines around a removal", () => {
    const patch = "@@ -4,3 +4,2 @@\n before\n-gone\n after";
    expect(linesOf(patch)).toEqual([4, 5]);
    expect(addedRangesOf(patch)).toBe("");
  });

  it("has no lines for a removed file", () => {
    expect(linesOf("@@ -1,2 +0,0 @@\n-a\n-b")).toEqual([]);
  });

  it("does not count the note about a missing newline", () => {
    const note = "\\ No newline at end of file";
    const patch = `@@ -1 +1,2 @@\n-a\n${note}\n+a\n+b\n${note}`;
    expect(linesOf(patch)).toEqual([1, 2]);
  });

  it("is not fooled by code that looks like a diff", () => {
    const patch = [
      "@@ -1,2 +1,3 @@",
      "--- a/file",
      "+++ b/file",
      "+@@ -1,1 +90,5 @@",
      " last",
      "",
    ].join("\n");
    expect(linesOf(patch)).toEqual([1, 2, 3]);
  });

  it("has no lines for a rename or a binary file, which come with no patch", () => {
    expect(linesOf(undefined)).toEqual([]);
  });
});
