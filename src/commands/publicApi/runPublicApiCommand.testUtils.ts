import { mock } from "bun:test";
import { Command } from "commander";

import {
  makeCallPublicApiMock,
  makeMockPlatformClient,
} from "~/shell/platform/createPlatformClient.testUtils.js";
import { createSignalRegistry } from "~/shell/signals/createSignalRegistry.js";

import { registerPublicApiCommands } from "./index.js";

// Generated commands read QAWOLF_ENVIRONMENT as environmentId, so a value in
// the developer's shell would change what the command sends.
async function withoutShellEnvironment<T>(run: () => Promise<T>): Promise<T> {
  const environment = process.env["QAWOLF_ENVIRONMENT"];
  delete process.env["QAWOLF_ENVIRONMENT"];
  try {
    return await run();
  } finally {
    if (environment !== undefined) {
      process.env["QAWOLF_ENVIRONMENT"] = environment;
    }
  }
}

// Runs a generated command against a mock platform and returns the mock, so a
// test can assert the input it was called with.
export function runPublicApiCommand(
  argv: string[],
): Promise<ReturnType<typeof makeCallPublicApiMock>> {
  return withoutShellEnvironment(() => runWithMockPlatform(argv));
}

async function runWithMockPlatform(
  argv: string[],
): Promise<ReturnType<typeof makeCallPublicApiMock>> {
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

export function resetPublicApiCommandMocks(): void {
  mock.restore();
  process.exitCode = 0;
}
