import { describe, expect, it } from "bun:test";

import {
  type PullRequestFacts,
  renderPullRequestBody,
} from "./renderPullRequestBody.js";
import { renderStepsLeft } from "./renderStepsLeft.js";

const done: PullRequestFacts = {
  agent: "codex",
  agentWhy: "You asked for it.",
  approve: true,
  areas: [],
  autoFix: "fast",
  autoMerge: "fast",
  canActionsApprove: true,
  canAppApprove: false,
  cliVersion: "2.30.0",
  comments: "bugs",
  defaultBranch: "main",
  app: "qa-wolf-code",
  isEnvironmentThere: true,
  hasMergeToken: false,
  isAutoMergeAllowed: true,
  isSkillUpdated: false,
  workflowsAfterMerge: [],
  isCheckRequired: true,
  isPublic: false,
  isSecretListRead: true,
  isWorkflowKept: false,
  missingSecrets: [],
  model: "gpt-6.2-sol",
  repository: "acme/widgets",
};
const steps = (facts: Partial<PullRequestFacts>) =>
  renderStepsLeft({ ...done, ...facts }, { isMerged: false });

describe("renderStepsLeft", () => {
  it("asks only for the merge when everything else is in place", () => {
    expect(steps({})).toEqual([
      "Merge this. Reviews start with the next pull request.",
    ]);
  });

  it("names a missing secret without asking for its value", () => {
    const [first] = steps({ missingSecrets: ["OPENAI_API_KEY"] });
    expect(first).toContain("gh secret set OPENAI_API_KEY --repo acme/widgets");
    expect(first).toStartWith("Add the");
  });

  it("warns a public repository about pull_request_target and forks", () => {
    const all = steps({ isCheckRequired: false, isPublic: true }).join("\n");
    expect(all).toContain("pull_request_target");
    expect(all).toContain("forks");
    expect(steps({ isCheckRequired: false }).join("\n")).not.toContain("forks");
  });

  it("offers the app that can approve before letting every workflow approve", () => {
    const setting =
      "**Allow GitHub Actions to create and approve pull requests**";
    const [first] = steps({ canActionsApprove: false });
    expect(first).toContain(setting);
    expect(first).toContain("Every workflow in this repository");
    expect(first).toContain("https://github.com/apps/qa-wolf-code");
    const withApp = steps({ canActionsApprove: false, canAppApprove: true });
    expect(withApp).toEqual(steps({}));
    const never = steps({ approve: false, canActionsApprove: false });
    expect(never.join("\n")).not.toContain(setting);
  });

  it("asks for a merge token only when a merge would skip a workflow", () => {
    const workflowsAfterMerge = ["ci.yml", "release.yml"];
    const [first] = steps({ workflowsAfterMerge });
    expect(first).toContain("ci.yml, release.yml would not run");
    expect(first).toContain("gh secret set QAWOLF_MERGE_TOKEN");
    expect(first).toContain(
      "target_name=acme&expires_in=365&contents=write&pull_requests=write",
    );
    for (const facts of [
      { hasMergeToken: true },
      { autoMerge: "off" },
    ] as const)
      expect(steps({ workflowsAfterMerge, ...facts })).toHaveLength(1);
  });

  it("asks for the app and the required check when they are missing", () => {
    const all = steps({ app: undefined, isCheckRequired: false }).join("\n");
    expect(all).toContain("https://github.com/apps/qa-wolf");
    expect(all).toContain("`QA Wolf Code Review` required on `main`");
  });
});

describe("renderPullRequestBody", () => {
  it("says which lanes merge by themselves", () => {
    const both = "Both lanes merge by themselves";
    expect(renderPullRequestBody({ ...done, autoMerge: "all" })).toContain(
      both,
    );
    const fast = renderPullRequestBody({ ...done, autoMerge: "fast" });
    expect(fast).toContain("Fast lane pull requests merge by themselves");
    expect(fast).not.toContain(both);
  });

  it.each([
    ["all", "Real bugs and nitpicks"],
    ["blocking", "Only what has to be fixed before the merge"],
    ["bugs", "Real bugs, big or small"],
  ] as const)("says what gets a comment with %s", (comments, chosen) => {
    expect(renderPullRequestBody({ ...done, comments })).toContain(
      `| Comments | ${chosen} |`,
    );
  });

  it.each([
    ["all", "Both lanes"],
    ["fast", "Fast lane pull requests"],
    ["off", "Only when someone asks"],
  ] as const)("says what gets fixed with %s", (autoFix, chosen) => {
    expect(renderPullRequestBody({ ...done, autoFix })).toContain(
      `| Fixes | ${chosen} |`,
    );
  });

  it("doesn't promise an approval that GitHub won't let Actions give", () => {
    const until = "Until this repository has the QA Wolf Code app";
    expect(
      renderPullRequestBody({ ...done, canActionsApprove: false }),
    ).toContain(until);
    expect(renderPullRequestBody({ ...done, app: undefined })).not.toContain(
      until,
    );
    const withApp = { canActionsApprove: false, canAppApprove: true };
    const body = renderPullRequestBody({ ...done, ...withApp });
    expect(body).not.toContain(until);
    expect(body).toContain("accepted its write access to code");
  });
});
