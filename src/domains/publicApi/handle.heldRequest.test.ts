import { afterEach, describe, expect, it, mock, type Mock } from "bun:test";
import { publicContractsV1 } from "@qawolf/api-contracts/v1";
import { z } from "zod";

import { makeFakeUI } from "~/shell/commandContext.testUtils.js";
import { createPlatformClient } from "~/shell/platform/createPlatformClient.js";
import {
  makeCallPublicApiMock,
  makeMockPlatformClient,
} from "~/shell/platform/createPlatformClient.testUtils.js";
import type {
  RequestOptions,
  WireError,
} from "~/shell/platform/createTrpcClient.js";
import { timeoutAbortError } from "~/shell/platform/slowFetch.testUtils.js";

import { buildCommandSpecs, type CommandSpec } from "./commandSpecs.js";
import { standInAnnotationJustifications } from "./contract.fixtures.js";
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

const activityWaitSpec = (): CommandSpec => {
  const spec = buildCommandSpecs({
    activity: { wait: publicContractsV1.activity.wait },
  }).find((candidate) => candidate.trpcPath === "public.activity.wait");
  if (!spec) throw new Error("activity.wait spec missing");
  return spec;
};

// A contract the CLI has never seen, so nothing names it ahead of time.
const thingGetSpec = (input: z.ZodObject): CommandSpec => {
  const contract = {
    annotations: {
      destructiveHint: false,
      openWorldHint: false,
      readOnlyHint: true,
    },
    annotationJustifications: standInAnnotationJustifications,
    description: "Gets a thing",
    input,
    kind: "read",
    name: "thing.get",
    output: z.object({}),
  } as const;
  const [spec] = buildCommandSpecs({ thing: { get: contract } });
  if (!spec) throw new Error("thing.get spec missing");
  return spec;
};

async function sentOptions(
  spec: CommandSpec,
  options: Record<string, unknown>,
): Promise<RequestOptions | undefined> {
  const callPublicApi = makeCallPublicApiMock().mockResolvedValue({
    ok: true,
    value: {},
  });
  const ctx = ctxWith(makeFakeUI(), makeMockPlatformClient({ callPublicApi }));

  const result = await handlePublicApiCommand(ctx, spec, options);

  expect(result).toBeUndefined();
  expect(callPublicApi).toHaveBeenCalledTimes(1);
  return callPublicApi.mock.calls[0]?.[2];
}

const timedOut: WireError = { kind: "timeout", timeoutMs: 60_000 };
const refused: WireError = {
  kind: "network",
  cause: new Error("Unable to connect."),
};

// Retries every failure a read retries except a reached deadline.
function expectNoRetryAfterTimeout(options: RequestOptions | undefined) {
  expect(options?.canRetry?.(timedOut)).toBe(false);
  expect(options?.canRetry?.(refused)).toBe(true);
}

async function fetchCallsFor(error: Error): Promise<number> {
  const fetch = mock<typeof globalThis.fetch>().mockRejectedValue(error);
  const platformClient = createPlatformClient("qawolf_key", {
    baseUrl: "https://app.qawolf.com",
    fetch: fetch as unknown as typeof globalThis.fetch,
    sleep: async () => {},
  });
  const ctx = ctxWith(makeFakeUI(), platformClient);

  await handlePublicApiCommand(ctx, runGetSpec(), {
    runId: "run-id",
    waitSeconds: "45",
  });
  return (fetch as unknown as Mock<typeof fetch>).mock.calls.length;
}

const runGet = (options: Record<string, unknown>) =>
  sentOptions(runGetSpec(), { runId: "run-id", ...options });

const activityWait = (options: Record<string, unknown>) =>
  sentOptions(activityWaitSpec(), { runIds: ["run-id"], ...options });

describe("a public API call that asks the server to hold it", () => {
  it("waits out the requested hold plus a margin, and is not retried after a timeout", async () => {
    const options = await runGet({ waitSeconds: "45" });

    expect(options?.timeoutMs).toBe(60_000);
    expectNoRetryAfterTimeout(options);
  });

  it("waits no longer than the server will hold", async () => {
    const options = await runGet({ waitSeconds: "300" });

    expect(options?.timeoutMs).toBe(60_000);
  });

  it("waits out the longest hold when no wait is given", async () => {
    const options = await runGet({});

    expect(options?.timeoutMs).toBe(60_000);
    expectNoRetryAfterTimeout(options);
  });

  it("keeps the client's defaults when it asks for no hold", async () => {
    expect(await runGet({ waitSeconds: "0" })).toBeUndefined();
  });

  it("does not retry a held call that timed out", async () => {
    expect(await fetchCallsFor(timeoutAbortError())).toBe(1);
  });

  it("still retries a held call whose connection failed", async () => {
    const refusedFetch = Object.assign(new TypeError("Unable to connect."), {
      code: "ConnectionRefused",
    });

    expect(await fetchCallsFor(refusedFetch)).toBe(3);
  });
});

describe("a contract that takes waitSeconds", () => {
  it("is held without the CLI naming it", async () => {
    const spec = thingGetSpec(
      z.object({ id: z.string(), waitSeconds: z.number().optional() }),
    );

    expect((await sentOptions(spec, { id: "id" }))?.timeoutMs).toBe(60_000);
  });

  it("keeps the client's defaults when it takes no waitSeconds", async () => {
    const spec = thingGetSpec(z.object({ id: z.string() }));

    expect(await sentOptions(spec, { id: "id" })).toBeUndefined();
  });
});

describe("activity.wait, which the server holds by default", () => {
  it("waits out the default hold when no wait is given", async () => {
    const options = await activityWait({});

    expect(options?.timeoutMs).toBe(60_000);
    expectNoRetryAfterTimeout(options);
  });

  it("waits out the requested hold", async () => {
    const options = await activityWait({ waitSeconds: "20" });

    expect(options?.timeoutMs).toBe(35_000);
    expectNoRetryAfterTimeout(options);
  });

  it("keeps the client's defaults when it asks for no hold", async () => {
    expect(await activityWait({ waitSeconds: "0" })).toBeUndefined();
  });
});
