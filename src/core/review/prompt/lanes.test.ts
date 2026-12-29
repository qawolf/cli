import { describe, expect, it } from "bun:test";

import { describeLanes } from "./reviewRules.js";

const lanes = (skill?: string) =>
  describeLanes({
    isListCut: false,
    rules: skill === undefined ? { nearby: [] } : { nearby: [], skill },
  }).join("\n");

describe("the lane rules", () => {
  it("never take a bug in the change as proof", () => {
    expect(lanes()).toContain(
      "Pick it as if every finding were already fixed.",
    );
    expect(lanes()).toContain("never put a bug in `evidence`");
  });

  it("give way to a team that says everything else is fast", () => {
    const words = "When Always Fast says that everything else is fast";
    expect(lanes("skill.md")).toContain(words);
    expect(lanes("skill.md")).toContain("any change to a workflow file");
    expect(lanes()).not.toContain(words);
  });
});
