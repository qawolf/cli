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

  it("doesn't take silence for a yes, because only an admin can read the setting", async () => {
    const facts = await readFacts({});
    expect(facts.isGhReady).toBe(true);
    expect(facts.canActionsApprove).toBe(false);
  });
});
