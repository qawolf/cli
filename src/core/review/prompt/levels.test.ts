import { describe, expect, it } from "bun:test";

import { describeLevels } from "./levels.js";

const linesOf = (comments: Parameters<typeof describeLevels>[0]) => {
  const lines = describeLevels(comments);
  const about = (start: string) =>
    lines.find((line) => line.startsWith(`- ${start}`));
  return { nitpick: about("**Nitpick:**"), small: about("`suggestion`:") };
};

describe("describeLevels", () => {
  it("posts small bugs and no nitpicks by default", () => {
    const { nitpick, small } = linesOf("bugs");
    expect(small).toContain("a real bug with less harm");
    expect(nitpick).toContain("leave it out");
  });

  it.each(["all", "blocking", "bugs"] as const)(
    "asks where a finding comes up here with `%s`",
    (comments) => {
      const text = describeLevels(comments).join("\n");
      expect(text).toContain("`seenHere`");
      expect(text).toContain("When you find nothing, it is a nitpick.");
    },
  );

  it("never lets a nitpick block when a team asks for all comments", () => {
    expect(linesOf("all").nitpick).toContain("never `blocking`");
  });

  it("offers no level below blocking when a team wants only those", () => {
    const { nitpick, small } = linesOf("blocking");
    expect(small).toBeUndefined();
    expect(nitpick).toContain("leave it out");
  });
});
