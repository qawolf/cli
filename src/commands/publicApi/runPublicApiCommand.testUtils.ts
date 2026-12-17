import { mock } from "bun:test";
import { Command } from "commander";

import {
  makeCallPublicApiMock,
  makeMockPlatformClient,
} from "~/shell/platform/createPlatformClient.testUtils.js";
import { createSignalRegistry } from "~/shell/signals/createSignalRegistry.js";

import { registerPublicApiCommands } from "./index.js";

// Runs a generated command against a mock platform and returns the mock, so a
// test can assert the input it was called with.
export async function runPublicApiCommand(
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
