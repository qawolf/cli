import { afterEach, expect, it, mock } from "bun:test";
import { Command } from "commander";
import { publicContractsV1 } from "@qawolf/api-contracts/v1";

import type { AuthCommandContext } from "~/shell/commandContext.js";
import { makeCtx, makeFakeUI } from "~/shell/commandContext.testUtils.js";
import {
  makeCallPublicApiMock,
  makeMockPlatformClient,
} from "~/shell/platform/createPlatformClient.testUtils.js";
import { createSignalRegistry } from "~/shell/signals/createSignalRegistry.js";

import { registerFlowsCommand } from "./index.js";
import type { withResolvedEnv } from "./withResolvedEnv.js";

const flow = {
  executionTarget: "Web - Chrome",
  flowId: "flow-id",
  name: "Login",
  path: "src/flows/login.flow.ts",
  readiness: "active",
  tags: [],
  url: "https://app.qawolf.com/flows/flow-id",
};

const callPublicApi = makeCallPublicApiMock().mockResolvedValue({
  ok: true,
  value: {
    flows: [
      {
        ...flow,
        team: { name: "Checkout", placement: "manual", teamId: "team-1" },
      },
      { ...flow, flowId: "flow-id-2" },
    ],
  },
});
const json = mock((_data: unknown) => {});
const ui = { ...makeFakeUI("json"), json, mode: "json" as const };

const fakeWithResolvedEnv: typeof withResolvedEnv =
  (_signals, args, fn) => async (): Promise<void> => {
    const ctx: AuthCommandContext = {
      ...makeCtx("json"),
      ui,
      apiKeySource: "env",
      platformClient: makeMockPlatformClient({ callPublicApi }),
    };
    await fn(ctx, args.explicit ?? "environment-id", {
      slug: undefined,
      name: undefined,
    });
  };

afterEach(() => {
  process.exitCode = 0;
  callPublicApi.mockClear();
  json.mockClear();
});

async function list(args: string[]): Promise<void> {
  const program = new Command().name("qawolf").exitOverride();
  registerFlowsCommand(program, createSignalRegistry(), {
    withResolvedEnv: fakeWithResolvedEnv,
  });
  await program.parseAsync(["flows", "list", ...args], { from: "user" });
}

function requestedTeamIds(): unknown {
  const call = callPublicApi.mock.calls[0];
  if (call === undefined) throw new Error("flow.list was never requested");
  expect(call[0]).toBe(publicContractsV1.flow.list);
  return (call[1] as { teamIds: unknown }).teamIds;
}

it("forwards each --team to flow.list as teamIds", async () => {
  await list(["--remote", "--env", "staging", "--team", "team-1"]);
  await list(["--remote", "--env", "staging", "--team", "a", "--team", "none"]);

  expect(requestedTeamIds()).toEqual(["team-1"]);
  expect(callPublicApi.mock.calls[1]?.[1]).toMatchObject({
    teamIds: ["a", "none"],
  });
});

it("omits teamIds without --team", async () => {
  await list(["--remote", "--env", "staging"]);

  expect(requestedTeamIds()).toBeUndefined();
});

it("shows the owning team in the JSON output", async () => {
  await list(["--remote", "--env", "staging"]);

  const items = json.mock.calls[0]?.[0] as Record<string, unknown>[];
  expect(items[0]?.["team"]).toEqual({ name: "Checkout", teamId: "team-1" });
  expect(items[1]).not.toHaveProperty("team");
});

it("refuses --team without --remote", async () => {
  await list(["--team", "team-1"]);

  expect(callPublicApi).not.toHaveBeenCalled();
  expect(process.exitCode).toBe(1);
});
