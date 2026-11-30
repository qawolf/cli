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

// A Tester pod exports QAWOLF_ENVIRONMENT, and the trigger contracts refuse
// environmentId on an issue trigger that starts an agent, so the CLI leaves the
// ambient value out of that one only.
it("leaves QAWOLF_ENVIRONMENT out of a trigger that refuses environmentId", async () => {
  const stderr = spyOn(process.stderr, "write").mockImplementation(() => true);
  const callPublicApi = makeCallPublicApiMock().mockResolvedValue({
    ok: true,
    value: {},
  });
  process.env["QAWOLF_ENVIRONMENT"] = "pod-environment-id";
  const run = (args: string[]) => {
    const program = new Command().name("qawolf").exitOverride();
    registerPublicApiCommands(program, createSignalRegistry(), {
      authDeps: {
        requireApiKey: async () => ({
          key: "qawolf_key",
          source: "env",
          workspaceId: undefined,
        }),
        createPlatform: () => makeMockPlatformClient({ callPublicApi }),
      },
      contracts: { trigger: publicContractsV1.trigger },
    });
    return program.parseAsync(["trigger", ...args, "--name", "Trigger"], {
      from: "user",
    });
  };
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
  const update = ["update", "--trigger-id", "trigger-id"];

  await run(["create", ...startAgent]);
  await run([...update, ...startAgent]);
  await run(["create", ...createSuite]);
  await run(["create", ...scheduledAgent]);

  const inputs = callPublicApi.mock.calls.map(([, input]) => input);
  expect(inputs).toHaveLength(4);
  expect(inputs[0]).not.toHaveProperty("environmentId");
  expect(inputs[1]).not.toHaveProperty("environmentId");
  for (const input of inputs.slice(2)) {
    expect(input).toMatchObject({ environmentId: "pod-environment-id" });
  }

  await run([
    ...update,
    "--environment-id",
    "flag-environment-id",
    ...startAgent,
  ]);

  expect(callPublicApi).toHaveBeenCalledTimes(4);
  expect(process.exitCode).toBe(1);
  expect(stderr).toHaveBeenCalledWith(
    expect.stringContaining(
      "environmentId does not apply when the action is startAgent.",
    ),
  );
});
