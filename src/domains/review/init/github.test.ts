import { describe, expect, it } from "bun:test";

import { readGitHubFacts } from "./github.js";

const settingPath = "repos/acme/widgets/actions/permissions/workflow";

const readFacts = (answers: Record<string, string>) =>
  readGitHubFacts(
    {
      platform: "linux",
      spawn: (_command, args) => {
        const line = args.join(" ");
        const known = Object.entries({
          "repo view": '{"visibility":"PRIVATE"}',
          ...answers,
        }).find(([start]) => line.startsWith(start));
        return Promise.resolve({
          exitCode: known ? 0 : 1,
          stderr: "",
          stdout: known?.[1] ?? "",
        });
      },
    },
    { defaultBranch: "main", name: "acme/widgets" },
  );

describe("readGitHubFacts", () => {
  it.each([
    ["true\n", true],
    ["false\n", false],
  ])("reads whether Actions may approve: %j", async (stdout, expected) => {
    const facts = await readFacts({ [`api ${settingPath}`]: stdout });
    expect(facts.canActionsApprove).toBe(expected);
  });

  it.each([
    ["github-actions\nqa-wolf\n", "qa-wolf", false],
    ["qa-wolf-code\n", "qa-wolf-code", true],
    ["qa-wolf-code\nqa-wolf\n", "qa-wolf", true],
    ["github-actions\nqa-wolf-spirit\n", undefined, false],
  ] as const)("finds the QA Wolf apps: %j", async (stdout, app, canApprove) => {
    const facts = await readFacts({
      "api repos/acme/widgets/commits/main/check-suites": stdout,
    });
    expect(facts.app).toBe(app);
    expect(facts.canAppApprove).toBe(canApprove);
  });

  const fromAnyone = { context: "QA Wolf Code Review" };
  const fromApp = { ...fromAnyone, integration_id: 65579 };
  const rulesWith = (check: object) => ({
    "api repos/acme/widgets/rules/branches/main": JSON.stringify([
      { type: "deletion" },
      { parameters: { required_status_checks: [check] }, type: "x" },
    ]),
  });
  const withApp = {
    "api repos/acme/widgets/commits/main/check-suites": "qa-wolf\n",
  };
  it.each([
    ["any source, with no app", rulesWith(fromAnyone), true],
    [
      "any source, with the app",
      { ...rulesWith(fromAnyone), ...withApp },
      false,
    ],
    ["the app", { ...rulesWith(fromApp), ...withApp }, true],
    ["another check", rulesWith({ context: "test" }), false],
    [
      "the app, in an older branch protection",
      {
        "api repos/acme/widgets/branches/main/protection": JSON.stringify({
          checks: [{ app_id: 65579, context: "QA Wolf Code Review" }],
        }),
        ...withApp,
      },
      true,
    ],
  ])("reads if the check is required: %s", async (_, answers, expected) => {
    const facts = await readFacts(answers);
    expect(facts.isCheckRequired).toBe(expected);
  });

  it("finds the bot that opens the release pull requests", async () => {
    const author = { is_bot: true, login: "app/acme-ci" };
    const facts = await readFacts({
      "pr list": JSON.stringify([
        { author, headRefName: "changeset-release/main" },
      ]),
    });
    expect(facts.releaseRules).toEqual(["acme-ci[bot]:changeset-release/*"]);
  });

  it("doesn't take silence for a yes, because only an admin can read the setting", async () => {
    const facts = await readFacts({});
    expect(facts.isGhReady).toBe(true);
    expect(facts.canActionsApprove).toBe(false);
  });
});
