import { describe, expect, it } from "bun:test";

import { type AutoFix, readAutoFix } from "./autoFix.js";

const skillWith = (line: string) =>
  `---\nname: code-review\nmetadata:\n  always-slow: "/src/billing/"\n  ${line}\n---\n# Rules\n`;

describe("readAutoFix", () => {
  it.each<[string, AutoFix | "unknown"]>([
    ["auto-fix: all", "all"],
    ['auto-fix: "all"  # we trust it', "all"],
    ["auto-fix: All # Slow ones too", "all"],
    ["auto-fix: fast", "fast"],
    ["auto-fix:", "fast"],
    ['auto-fix: "off"', "off"],
    ["other: all", "fast"],
    ["auto-fix: slow", "unknown"],
  ])("reads %s as %s", (line, expected) => {
    expect(readAutoFix(skillWith(line))).toBe(expected);
  });

  it("reads nothing outside the frontmatter", () => {
    expect(readAutoFix("---\nname: x\n---\n  auto-fix: all\n")).toBe("fast");
  });
});
