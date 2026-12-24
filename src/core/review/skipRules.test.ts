import { describe, expect, it } from "bun:test";

import { findReleaseRules, skipsReview } from "./skipRules.js";

const skillWith = (skip: string) =>
  `---\nname: code-review\nmetadata:\n  skip: "${skip}"\n---\n`;
const skip = "renovate[bot] @Release-Bot:release/* release-bot:sync.main";

describe("the pull requests that a team skips", () => {
  it.each([
    ["renovate[bot]", "renovate/bun", true],
    ["renovate", "renovate/bun", false],
    ["release-bot", "release/2.0/hotfix", true],
    ["release-bot", "my-release/2.0", false],
    ["release-bot", "sync.main", true],
    ["release-bot", "sync-main", false],
    ["casey", "release/2.0", false],
  ])("%s opening %s: %p", (authorLogin, headRef, isSkipped) => {
    expect(skipsReview(skillWith(skip), { authorLogin, headRef })).toBe(
      isSkipped,
    );
  });

  it("never matches everyone", () => {
    const pull = { authorLogin: "casey", headRef: "release/2.0" };
    for (const rule of ["", "*:release/*", ":release/*", "release/*"])
      expect(skipsReview(skillWith(rule), pull)).toBe(false);
  });

  it("starts with the bot that opens the release pull requests", () => {
    const by = (login: string, headRefName: string, isBot = true) => ({
      author: { is_bot: isBot, login },
      headRefName,
    });
    const rules = findReleaseRules([
      by("app/acme-ci", "changeset-release/main"),
      by("app/acme-ci", "changeset-release/next"),
      by("app/renovate", "renovate/bun"),
      by("casey", "changeset-release/mine", false),
    ]);
    expect(rules).toEqual(["acme-ci[bot]:changeset-release/*"]);
    expect(
      skipsReview(skillWith(rules.join(" ")), {
        authorLogin: "acme-ci[bot]",
        headRef: "changeset-release/main",
      }),
    ).toBe(true);
  });
});
