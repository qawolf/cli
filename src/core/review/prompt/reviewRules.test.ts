import { describe, expect, it } from "bun:test";

import {
  describeHowToCheckSmallPush,
  describeHowToReview,
} from "./reviewRules.js";

describe.each([
  ["a full review", describeHowToReview],
  ["a small push", describeHowToCheckSmallPush],
])("what %s leaves out", (_, describeHow) => {
  const aboutStyle = (comments: Parameters<typeof describeHow>[0]) =>
    describeHow(comments).find((line) => line.startsWith("- Style"));

  it("is not style when a team asks for all comments", () => {
    expect(aboutStyle("all")).toBeUndefined();
  });

  it("is style, except what the team asks for itself", () => {
    expect(aboutStyle("bugs")).toContain("unless a line that the team wrote");
  });

  it("is all style when a team wants only blocking problems", () => {
    expect(aboutStyle("blocking")).toBe("- Style, naming and formatting.");
  });
});
