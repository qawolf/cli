import { afterEach, expect, it, mock, spyOn } from "bun:test";
import { publicContractsV1 } from "@qawolf/api-contracts/v1";
import { Command } from "commander";

import {
  makeCallPublicApiMock,
  makeMockPlatformClient,
} from "~/shell/platform/createPlatformClient.testUtils.js";
import { createSignalRegistry } from "~/shell/signals/createSignalRegistry.js";

import { registerPublicApiCommands } from "./index.js";

const originalEnvironment = process.env["QAWOLF_ENVIRONMENT"];

afterEach(() => {
  mock.restore();
  process.exitCode = 0;
  if (originalEnvironment === undefined) {
    delete process.env["QAWOLF_ENVIRONMENT"];
  } else {
    process.env["QAWOLF_ENVIRONMENT"] = originalEnvironment;
  }
});

// A Tester pod exports QAWOLF_ENVIRONMENT, and the trigger and loop contracts
// refuse environmentId on a deployment and on an issue that starts an agent, so
// the CLI leaves the ambient value out of those two only.
it.each([
  ["trigger", "--trigger-id"],
  ["loop", "--loop-id"],
])(
  "leaves QAWOLF_ENVIRONMENT out of a %s that refuses environmentId",
  async (group, idFlag) => {
    const stderr = spyOn(process.stderr, "write").mockImplementation(
      () => true,
    );
    const callPublicApi = makeCallPublicApiMock().mockResolvedValue({
      ok: true,
      value: {},
    });
    process.env["QAWOLF_ENVIRONMENT"] = "pod-environment-id";
    const run = (args: string[]) => {
      const program = new Command()
        .name("qawolf")
        .option("--json", "Output as JSON")
        .exitOverride();
      registerPublicApiCommands(program, createSignalRegistry(), {
        authDeps: {
          requireApiKey: async () => ({
            key: "qawolf_key",
            source: "env",
            workspaceId: undefined,
          }),
          createPlatform: () => makeMockPlatformClient({ callPublicApi }),
        },
        contracts: publicContractsV1,
      });
      return program.parseAsync(
        ["--json", group, ...args, "--name", "Trigger"],
        {
          from: "user",
        },
      );
    };
    const deployment = [
      "--kind",
      "deployment",
      "--environment-ids",
      "deploy-environment-id",
      "--action-tag-names",
      "smoke",
    ];
    const issue = ["--kind", "issue", "--issue-type", "bug"];
    const startAgent = [
      ...issue,
      "--issue-event",
      "created",
      "--action-kind",
      "startAgent",
      "--action-instructions",
      "Fix the bug.",
    ];
    const createSuite = [
      ...issue,
      "--issue-event",
      "created",
      "--action-tag-names",
      "smoke",
    ];
    const scheduledAgent = [
      "--kind",
      "schedule",
      "--cadence",
      "hourly",
      "--timezone-id",
      "UTC",
      "--action-kind",
      "startAgent",
      "--action-instructions",
      "Check the app.",
    ];
    const update = ["update", idFlag, "trigger-id"];
    const explicit = ["--environment-id", "flag-environment-id"];

    await run(["create", ...deployment]);
    await run([...update, ...deployment]);
    await run(["create", ...startAgent]);
    await run([...update, ...startAgent]);
    await run(["create", ...createSuite]);
    await run(["create", ...scheduledAgent]);

    const inputs = callPublicApi.mock.calls.map(([, input]) => input);
    expect(inputs).toHaveLength(6);
    for (const input of inputs.slice(0, 2)) {
      expect(input).toMatchObject({
        environmentIds: ["deploy-environment-id"],
      });
    }
    for (const input of inputs.slice(0, 4)) {
      expect(input).not.toHaveProperty("environmentId");
    }
    for (const input of inputs.slice(4)) {
      expect(input).toMatchObject({ environmentId: "pod-environment-id" });
    }

    await run(["create", ...explicit, ...deployment]);
    await run([...update, ...explicit, ...deployment]);
    await run([...update, ...explicit, ...startAgent]);

    expect(callPublicApi).toHaveBeenCalledTimes(6);
    expect(process.exitCode).toBe(1);
    const errors = stderr.mock.calls.map(([text]) => String(text)).join("");
    expect(
      errors.split(
        "A deployment trigger takes environmentIds or environmentPattern, not environmentId.",
      ),
    ).toHaveLength(3);
    expect(errors).toContain(
      "environmentId does not apply when the action is startAgent.",
    );

    // A pull request loop accepts environmentId even when it starts an agent.
    if (group === "loop") {
      await run([
        "create",
        "--kind",
        "pullRequest",
        "--repository-pattern",
        "acme/web",
        "--events",
        "opened",
        "--action-kind",
        "startAgent",
        "--action-instructions",
        "Review the change.",
      ]);
      expect(callPublicApi.mock.calls[6]?.[1]).toMatchObject({
        environmentId: "pod-environment-id",
      });
    }
  },
);
