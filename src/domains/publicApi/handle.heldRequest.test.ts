import { afterEach, describe, expect, it, mock, type Mock } from "bun:test";
import { publicContractsV1 } from "@qawolf/api-contracts/v1";

import { makeFakeUI } from "~/shell/commandContext.testUtils.js";
import { createPlatformClient } from "~/shell/platform/createPlatformClient.js";
import {
  makeCallPublicApiMock,
  makeMockPlatformClient,
} from "~/shell/platform/createPlatformClient.testUtils.js";
import type { RequestOptions } from "~/shell/platform/createTrpcClient.js";
import { timeoutAbortError } from "~/shell/platform/slowFetch.testUtils.js";

import { buildCommandSpecs, type CommandSpec } from "./commandSpecs.js";
import { handlePublicApiCommand } from "./handle.js";
import { ctxWith } from "./handle.testUtils.js";

afterEach(() => {
  mock.restore();
});

const runGetSpec = (): CommandSpec => {
  const spec = buildCommandSpecs({
    run: { get: publicContractsV1.run.get },
  }).find((candidate) => candidate.trpcPath === "public.run.get");
  if (!spec) throw new Error("run.get spec missing");
  return spec;
};

async function sentOptions(
  options: Record<string, unknown>,
): Promise<RequestOptions | undefined> {
  const callPublicApi = makeCallPublicApiMock().mockResolvedValue({
    ok: true,
    value: { runId: "run-id" },
  });
  const ctx = ctxWith(makeFakeUI(), makeMockPlatformClient({ callPublicApi }));

  const result = await handlePublicApiCommand(ctx, runGetSpec(), {
    runId: "run-id",
    ...options,
  });

  expect(result).toBeUndefined();
  expect(callPublicApi).toHaveBeenCalledTimes(1);
  return callPublicApi.mock.calls[0]?.[2];
}

describe("a public API call that asks the server to hold it", () => {
  it("waits out the requested hold plus a margin, and is sent once", async () => {
    const options = await sentOptions({ waitSeconds: "45" });

    expect(options?.timeoutMs).toBe(60_000);
    expect(options?.canRetry?.()).toBe(false);
  });

  it("waits no longer than the server will hold", async () => {
    const options = await sentOptions({ waitSeconds: "300" });

    expect(options?.timeoutMs).toBe(60_000);
  });

  it("keeps the client's defaults when it asks for no hold", async () => {
    expect(await sentOptions({})).toBeUndefined();
    expect(await sentOptions({ waitSeconds: "0" })).toBeUndefined();
  });

  it("does not retry a held call that timed out", async () => {
    const fetch = mock<typeof globalThis.fetch>().mockRejectedValue(
      timeoutAbortError(),
    ) as unknown as typeof globalThis.fetch;
    const platformClient = createPlatformClient("qawolf_key", {
      baseUrl: "https://app.qawolf.com",
      fetch,
      sleep: async () => {},
    });
    const ctx = ctxWith(makeFakeUI(), platformClient);

    const result = await handlePublicApiCommand(ctx, runGetSpec(), {
      runId: "run-id",
      waitSeconds: "45",
    });

    expect(result?.error).toContain("timed out after 60s");
    expect((fetch as unknown as Mock<typeof fetch>).mock.calls).toHaveLength(1);
  });
});
