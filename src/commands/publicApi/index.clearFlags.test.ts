import { afterEach, describe, expect, it, mock } from "bun:test";
import { Command } from "commander";
import { publicContractsV1 } from "@qawolf/api-contracts/v1";

import {
  makeCallPublicApiMock,
  makeMockPlatformClient,
} from "~/shell/platform/createPlatformClient.testUtils.js";
import { createSignalRegistry } from "~/shell/signals/createSignalRegistry.js";

import { registerPublicApiCommands } from "./index.js";

afterEach(() => {
  mock.restore();
  process.exitCode = undefined;
});

async function run(argv: string[]) {
  const callPublicApi = makeCallPublicApiMock().mockResolvedValue({
    ok: true,
    value: {},
  });
  const program = new Command().name("qawolf").exitOverride();
  program.configureOutput({ writeErr: () => {}, writeOut: () => {} });
  registerPublicApiCommands(program, createSignalRegistry(), {
    authDeps: {
      requireApiKey: async () => ({
        key: "qawolf_key",
        source: "env",
        workspaceId: undefined,
      }),
      createPlatform: () => makeMockPlatformClient({ callPublicApi }),
    },
  });
  await program.parseAsync(argv, { from: "user" });
  return callPublicApi;
}

const teamUpdate = ["team", "update", "--team-id", "team-id", "--name", "QA"];

describe("team update --is-default", () => {
  it("sends nothing when the flag is left out", async () => {
    const call = await run(teamUpdate);

    expect(call).toHaveBeenCalledWith(publicContractsV1.team.update, {
      name: "QA",
      teamId: "team-id",
    });
  });

  it("sends true for --is-default", async () => {
    const call = await run([...teamUpdate, "--is-default"]);

    expect(call).toHaveBeenCalledWith(publicContractsV1.team.update, {
      isDefault: true,
      name: "QA",
      teamId: "team-id",
    });
  });

  it("sends false for --no-is-default", async () => {
    const call = await run([...teamUpdate, "--no-is-default"]);

    expect(call).toHaveBeenCalledWith(publicContractsV1.team.update, {
      isDefault: false,
      name: "QA",
      teamId: "team-id",
    });
  });
});

const linear = [
  "issueTracker",
  "chooseLinearNewIssueDefaults",
  "--target-id",
  "target-id",
  "--revision",
  "revision",
];

describe("issueTracker chooseLinearNewIssueDefaults label flags", () => {
  it("sends no labels when the flags are left out", async () => {
    const call = await run(linear);

    expect(call).toHaveBeenCalledWith(
      publicContractsV1.issueTracker.chooseLinearNewIssueDefaults,
      { revision: "revision", targetId: "target-id" },
    );
  });

  it("sends the given label ids", async () => {
    const call = await run([...linear, "--label-ids", "a", "b"]);

    expect(call).toHaveBeenCalledWith(
      publicContractsV1.issueTracker.chooseLinearNewIssueDefaults,
      { labelIds: ["a", "b"], revision: "revision", targetId: "target-id" },
    );
  });

  it("sends an empty list for --clear-label-ids", async () => {
    const call = await run([...linear, "--clear-label-ids"]);

    expect(call).toHaveBeenCalledWith(
      publicContractsV1.issueTracker.chooseLinearNewIssueDefaults,
      { labelIds: [], revision: "revision", targetId: "target-id" },
    );
  });

  it("clears one environment's labels", async () => {
    const call = await run([
      ...linear,
      "--environment-labels-environment-id",
      "environment-id",
      "--clear-environment-labels-label-ids",
    ]);

    expect(call).toHaveBeenCalledWith(
      publicContractsV1.issueTracker.chooseLinearNewIssueDefaults,
      {
        environmentLabels: { environmentId: "environment-id", labelIds: [] },
        revision: "revision",
        targetId: "target-id",
      },
    );
  });

  it("refuses to clear an environment's labels without its id", async () => {
    const call = await run([...linear, "--clear-environment-labels-label-ids"]);

    expect(call).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
  });

  it("refuses label ids together with --clear-label-ids", async () => {
    const error = await run([
      ...linear,
      "--label-ids",
      "a",
      "--clear-label-ids",
    ]).catch((caught: unknown) => caught);

    expect(String(error)).toContain("cannot be used with option '--label-ids");
  });
});

describe("issueTracker chooseJiraNewIssueDefaults --clear-labels", () => {
  it("sends an empty list", async () => {
    const call = await run([
      "issueTracker",
      "chooseJiraNewIssueDefaults",
      "--target-id",
      "target-id",
      "--revision",
      "revision",
      "--clear-labels",
    ]);

    expect(call).toHaveBeenCalledWith(
      publicContractsV1.issueTracker.chooseJiraNewIssueDefaults,
      { labels: [], revision: "revision", targetId: "target-id" },
    );
  });
});
