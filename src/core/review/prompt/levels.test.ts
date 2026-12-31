import { describe, expect, it } from "bun:test";

import type { Comments } from "~/core/review/comments.js";

import { describeLevels } from "./levels.js";
import type { PromptProfile } from "./profile.js";

const linesOf = (comments: Comments, profile?: PromptProfile) => {
  const lines = describeLevels({ comments, profile });
  const about = (start: string) =>
    lines.find((line) => line.startsWith(`- ${start}`));
  return {
    blocking: about("`blocking`:"),
    nitpick: about("**Nitpick:**"),
    rare: about("**Rare:**"),
    small: about("`suggestion`:"),
  };
};

describe("describeLevels", () => {
  it("posts small bugs and no nitpicks by default", () => {
    const { nitpick, small } = linesOf("bugs");
    expect(small).toContain("a real bug with noticeable harm");
    expect(nitpick).toContain("leave it out");
  });

  it.each(["all", "blocking", "bugs"] as const)(
    "accepts realistic external triggers without in-repo tests and checks sibling code with `%s`",
    (comments) => {
      const text = describeLevels({ comments }).join("\n");
      expect(text).toContain(
        "even when no test in this repository exercises them.",
      );
      expect(text).toContain("judge them by those real callers");
      expect(text).toContain(
        "Check how sibling code in this repository uses the same external API",
      );
    },
  );

  it.each(["all", "blocking", "bugs"] as const)(
    "blocks on a catastrophic bug with `%s`, and gates rare triggers by serious harm",
    (comments) => {
      const { blocking, rare } = linesOf(comments);
      expect(blocking).toContain("a catastrophic one, however rare");
      expect(rare).toContain("only when the harm is serious");
      expect(rare).toContain("that the chance is low");
      expect(rare).toContain("still `blocking`");
    },
  );

  it("lists style, rule-only, still-does-its-job, and intentional behavior under nitpicks", () => {
    const kinds = describeLevels({ comments: "bugs" }).filter((line) =>
      line.startsWith("  - "),
    );
    expect(kinds).toHaveLength(4);
    expect(kinds[0]).toContain("the software does the same thing either way");
    expect(kinds[1]).toContain("nothing goes wrong for anyone");
    expect(kinds[2]).toContain("The software still does its job");
    expect(kinds[3]).toContain("meant to work this way");
  });

  it("never lets a nitpick block when a team asks for all comments", () => {
    expect(linesOf("all").nitpick).toContain("never `blocking`");
  });

  it("offers no level below blocking when a team wants only those", () => {
    const { nitpick, small } = linesOf("blocking");
    expect(small).toBeUndefined();
    expect(nitpick).toContain("leave it out");
  });
});
