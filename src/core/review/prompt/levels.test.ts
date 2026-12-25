import { describe, expect, it } from "bun:test";

import { describeLevels } from "./levels.js";

const linesOf = (comments: Parameters<typeof describeLevels>[0]) => {
  const lines = describeLevels(comments);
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
    expect(small).toContain("a real bug with less harm");
    expect(nitpick).toContain("leave it out");
  });

  it.each(["all", "blocking", "bugs"] as const)(
    "keeps a bug that nobody was seen running into with `%s`",
    (comments) => {
      const text = describeLevels(comments).join("\n");
      expect(text).toContain("How unlikely it is never makes it a nitpick.");
      expect(text).toContain("say that in `seenHere` and keep the finding.");
    },
  );

  it.each(["all", "blocking", "bugs"] as const)(
    "blocks on a catastrophic bug with `%s`, and says that it is rare",
    (comments) => {
      const { blocking, rare } = linesOf(comments);
      expect(blocking).toContain("a catastrophic one, however rare");
      expect(rare).toContain("that the chance is low");
      expect(rare).toContain("still `blocking`");
    },
  );

  it("calls only what changes nothing for anyone a nitpick", () => {
    const kinds = describeLevels("bugs").filter((line) =>
      line.startsWith("  - "),
    );
    expect(kinds).toHaveLength(2);
    expect(kinds[0]).toContain("the software does the same thing either way");
    expect(kinds[1]).toContain("nothing goes wrong for anyone");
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
