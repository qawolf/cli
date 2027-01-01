import { describe, expect, it } from "bun:test";

import type { Comments } from "~/core/review/comments.js";

import {
  describeHowToCheckSmallPush,
  describeHowToReview,
} from "./reviewRules.js";

describe.each([
  ["a full review", describeHowToReview],
  ["a small push", describeHowToCheckSmallPush],
])("what %s leaves out", (_, describeHow) => {
  const aboutStyle = (comments: Comments) =>
    describeHow({ comments }).find((line) => line.startsWith("- Style"));

  it("keeps real bugs on valid external inputs and gates rare triggers by serious harm", () => {
    const text = describeHow({ comments: "bugs" }).join("\n");
    expect(text).toContain(
      "don't drop a real bug only because no test here passes that input",
    );
    expect(text).toContain(
      "For internal code, judge it by its real callers in this repository",
    );
    expect(text).toContain(
      "When a problem needs an unusual or unlikely trigger",
    );
    expect(text).toContain("keep it only when the harm is serious");
    expect(text).toContain("Put each problem that you drop in `considered`");
    expect(text).toContain(
      "- An implausible setup that violates the type, schema or documented contract, unless the result is catastrophic.",
    );
  });

  it("leaves out intentional behavior changes while keeping unintended regressions", () => {
    expect(describeHow({ comments: "bugs" })).toContain(
      "- Behavior the pull request intentionally changes, unless it unintentionally breaks a user workflow, a documented public contract, or an unrelated caller, or loses data the author did not mean to affect.",
    );
  });

  it("is what a linter reports, and never a build or a test that the change breaks", () => {
    const text = describeHow({ comments: "bugs" }).join("\n");
    expect(text).toContain("- What a linter or a formatter would report.");
    expect(text).not.toContain("a type checker or a test run would report");
    expect(text).toContain("a type check or a test that this change breaks");
  });

  it("is an old problem only when the change doesn't make it more likely", () => {
    expect(describeHow({ comments: "bugs" })).toContain(
      "- Problems that were there before, unless this change makes them worse, more likely or easier to run into.",
    );
  });

  it("is not style when a team asks for all comments", () => {
    expect(aboutStyle("all")).toBeUndefined();
  });

  it.each([
    ["all" as const, "unless a rule file asks"],
    ["bugs" as const, "unless a line that the team wrote itself"],
    ["blocking" as const, "or for work outside this change."],
  ])("is a request for tests with `%s`: %s", (comments, end) => {
    const about = describeHow({ comments }).filter((line) =>
      line.startsWith("- Requests"),
    );
    expect(about).toHaveLength(1);
    expect(about[0]).toContain("more or better tests");
    expect(about[0]).toContain(end);
  });

  const aboutWork = (comments: Comments) =>
    describeHow({ comments }).filter((line) =>
      line.includes("whose cost nobody would notice"),
    );

  it.each(["blocking", "bugs"] as const)(
    "is a database call too many with `%s`, unless it gets large here",
    (comments) => {
      const about = aboutWork(comments);
      expect(about).toHaveLength(1);
      expect(about[0]).toContain("database and network calls included");
      expect(about[0]).toContain("when it gets large enough here");
      expect(about[0]).toContain("The most that the code allows");
    },
  );

  it("is not a database call too many when a team asks for all comments", () => {
    expect(aboutWork("all")).toHaveLength(1);
    expect(aboutWork("all")[0]).toContain("Do report avoidable database");
  });

  it("is style, except what the team asks for itself", () => {
    expect(aboutStyle("bugs")).toContain("unless a line that the team wrote");
  });

  it("is all style when a team wants only blocking problems", () => {
    expect(aboutStyle("blocking")).toBe("- Style, naming and formatting.");
  });

  it("omits tool-batching and read-limit micromanagement while keeping review angles", () => {
    const text = describeHow({ comments: "bugs" }).join("\n");
    expect(text).not.toContain("in one command");
    expect(text).not.toContain("in one step");
    expect(text).not.toContain("at most 300 lines");
    expect(text).not.toContain("Don't read the same lines twice");
    expect(text).not.toContain("write a message with every problem");
    expect(text).toContain("Search the repository for every name");
  });
});
