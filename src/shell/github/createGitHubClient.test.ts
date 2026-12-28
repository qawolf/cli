import { describe, expect, it, mock } from "bun:test";
import { z } from "zod";

import { createGitHubClient } from "./createGitHubClient.js";

const itemSchema = z.object({ id: z.number() });

function makeClient(answers: (Error | Response)[]) {
  const fetch = mock((_url: string, _init: RequestInit) => {
    const answer = answers.shift();
    if (!answer) throw Error("The test gave no more answers");
    return answer instanceof Error
      ? Promise.reject(answer)
      : Promise.resolve(answer);
  });
  const client = createGitHubClient({
    fetch,
    sleep: () => Promise.resolve(),
    token: "secret",
  });
  return { client, fetch };
}

describe("createGitHubClient", () => {
  it("sends the token, the query and a JSON body", async () => {
    const { client, fetch } = makeClient([Response.json({ id: 1 })]);
    const answer = await client.request(itemSchema, {
      body: { event: "COMMENT" },
      method: "POST",
      path: "/repos/acme/shop/pulls/1/reviews",
      query: { a: "b c" },
    });
    expect(answer).toEqual({ data: { id: 1 }, type: "ok" });
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe(
      "https://api.github.com/repos/acme/shop/pulls/1/reviews?a=b+c",
    );
    expect(init?.body).toBe('{"event":"COMMENT"}');
    expect(new Headers(init?.headers).get("authorization")).toBe(
      "Bearer secret",
    );
  });

  it("answers GitHub's own message when it refuses", async () => {
    const { client } = makeClient([
      Response.json({ message: "Not permitted" }, { status: 422 }),
    ]);
    expect(await client.request(itemSchema, { path: "/x" })).toEqual({
      message: "Not permitted",
      status: 422,
      type: "failed",
    });
  });

  it.each([
    [
      [{ message: "No commits between main and rule" }],
      "Validation Failed: No commits between main and rule",
    ],
    [
      [{ code: "invalid", field: "head", resource: "PullRequest" }],
      "Validation Failed: head is invalid",
    ],
    [
      [{ code: "missing", resource: "Label" }],
      "Validation Failed: Label is missing",
    ],
    [["Too long", "Too old"], "Validation Failed: Too long; Too old"],
    [[{ resource: "PullRequest" }], "Validation Failed"],
    ["Too long", "Validation Failed"],
  ])("adds the reasons that GitHub lists: %j", async (errors, message) => {
    const { client } = makeClient([
      Response.json({ errors, message: "Validation Failed" }, { status: 422 }),
    ]);
    expect(await client.request(itemSchema, { path: "/x" })).toEqual({
      message,
      status: 422,
      type: "failed",
    });
  });

  it("sends a read again after a server error or a lost connection", async () => {
    const { client, fetch } = makeClient([
      new Response("", { status: 502 }),
      Error("socket closed"),
      Response.json({ id: 1 }),
    ]);
    const answer = await client.request(itemSchema, { path: "/x" });
    expect(answer.type).toBe("ok");
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("never sends a write twice, because the first one may have worked", async () => {
    const { client, fetch } = makeClient([new Response("", { status: 502 })]);
    const answer = await client.request(itemSchema, {
      method: "POST",
      path: "/x",
    });
    expect(answer).toMatchObject({ status: 502, type: "failed" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reads every page", async () => {
    const full = Array.from({ length: 100 }, (_, id) => ({ id }));
    const { client, fetch } = makeClient([
      Response.json(full),
      Response.json([{ id: 100 }]),
    ]);
    const answer = await client.list(itemSchema, { path: "/x" });
    expect(answer.type === "ok" && answer.data).toHaveLength(101);
    expect(fetch.mock.calls[1]?.[0]).toContain("page=2");
  });

  it("answers a failure for an answer with another shape", async () => {
    const { client } = makeClient([Response.json({ id: "one" })]);
    const answer = await client.request(itemSchema, { path: "/x" });
    expect(answer).toMatchObject({ status: 0, type: "failed" });
  });

  it("answers a refused GraphQL mutation as a failure", async () => {
    const { client } = makeClient([
      Response.json({ data: {}, errors: [{ message: "Head moved" }] }),
    ]);
    expect(await client.graphql(itemSchema, "mutation {}", {})).toEqual({
      message: "Head moved",
      status: 200,
      type: "failed",
    });
  });
});
