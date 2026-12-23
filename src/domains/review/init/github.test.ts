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
    ["github-actions\nqa-wolf\n", true],
    ["qa-wolf-code\n", true],
    ["github-actions\nqa-wolf-spirit\n", false],
  ])("finds either QA Wolf app: %j", async (stdout, expected) => {
    const facts = await readFacts({
      "api repos/acme/widgets/commits/main/check-suites": stdout,
    });
    expect(facts.hasApp).toBe(expected);
  });

  it("doesn't take silence for a yes, because only an admin can read the setting", async () => {
    const facts = await readFacts({});
    expect(facts.isGhReady).toBe(true);
    expect(facts.canActionsApprove).toBe(false);
  });
});
