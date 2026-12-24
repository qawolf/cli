import { describe, expect, it, mock } from "bun:test";
import { z } from "zod";

import { createGitHubClient } from "./createGitHubClient.js";

const itemSchema = z.object({ id: z.number() });
const comment = { method: "POST", path: "/x" } as const;
const secondaryLimit =
  "You have exceeded a secondary rate limit and have been temporarily blocked from content creation.";

function refuse(
  message: string,
  {
    headers = {},
    status = 403,
  }: { headers?: Record<string, string>; status?: number } = {},
) {
  return Response.json({ message }, { headers, status });
}

function makeClient(answers: Response[]) {
  const fetch = mock((_url: string, _init: RequestInit) => {
    const answer = answers.shift();
    if (!answer) throw Error("The test gave no more answers");
    return Promise.resolve(answer);
  });
  const waits: number[] = [];
  const announced: number[] = [];
  const client = createGitHubClient({
    fetch,
    onRateLimit: (waitMs) => announced.push(waitMs),
    sleep: (waitMs) => {
      waits.push(waitMs);
      return Promise.resolve();
    },
    token: "secret",
  });
  return { announced, client, fetch, waits };
}

describe("createGitHubClient under a rate limit", () => {
  it("posts a comment again after a minute, and says that it waits", async () => {
    const { announced, client, waits } = makeClient([
      refuse(secondaryLimit),
      Response.json({ id: 1 }),
    ]);
    expect(await client.request(itemSchema, comment)).toEqual({
      data: { id: 1 },
      type: "ok",
    });
    expect(waits).toEqual([60_000]);
    expect(announced).toEqual([60_000]);
  });

  it("waits as long as GitHub asks", async () => {
    const { client, waits } = makeClient([
      refuse("Slow down", { headers: { "retry-after": "7" } }),
      Response.json({ id: 1 }),
    ]);
    expect((await client.request(itemSchema, comment)).type).toBe("ok");
    expect(waits).toEqual([7000]);
  });

  it("waits until the hourly limit starts again", async () => {
    const resetsAt = Math.floor(Date.now() / 1000) + 30;
    const { client, waits } = makeClient([
      refuse("API rate limit exceeded", {
        headers: {
          "x-ratelimit-remaining": "0",
          "x-ratelimit-reset": String(resetsAt),
        },
      }),
      Response.json({ id: 1 }),
    ]);
    expect((await client.request(itemSchema, comment)).type).toBe("ok");
    expect(waits[0]).toBeGreaterThan(28_000);
    expect(waits[0]).toBeLessThanOrEqual(31_000);
  });

  it("gives up at once when the limit lasts longer than the job can wait", async () => {
    const { client, fetch, waits } = makeClient([
      refuse(secondaryLimit, { headers: { "retry-after": "3600" } }),
    ]);
    expect(await client.request(itemSchema, comment)).toEqual({
      message: secondaryLimit,
      status: 429,
      type: "failed",
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(waits).toEqual([]);
  });

  it("shares four minutes of waiting between all requests", async () => {
    const { client, waits } = makeClient([
      refuse(secondaryLimit),
      refuse(secondaryLimit),
      refuse(secondaryLimit),
      refuse(secondaryLimit),
      refuse(secondaryLimit),
    ]);
    const first = await client.request(itemSchema, comment);
    const second = await client.request(itemSchema, comment);
    expect(first).toMatchObject({ status: 429, type: "failed" });
    expect(second).toMatchObject({ status: 429, type: "failed" });
    expect(waits).toEqual([60_000, 120_000, 60_000]);
  });

  it("does not send a refused permission again", async () => {
    const { client, fetch } = makeClient([
      refuse("Resource not accessible by integration", {
        headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1" },
      }),
    ]);
    expect(await client.request(itemSchema, comment)).toMatchObject({
      status: 403,
      type: "failed",
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("waits for GraphQL, which answers 200 when it is limited", async () => {
    const { client, waits } = makeClient([
      Response.json({ data: {}, errors: [{ message: secondaryLimit }] }),
      Response.json({ data: { id: 1 } }),
    ]);
    expect(await client.graphql(itemSchema, "mutation {}", {})).toEqual({
      data: { id: 1 },
      type: "ok",
    });
    expect(waits).toEqual([60_000]);
  });
});
