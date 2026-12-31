import { describe, expect, it, mock } from "bun:test";

import { requestAppToken } from "./requestAppToken.js";

const env = {
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: "request-secret",
  ACTIONS_ID_TOKEN_REQUEST_URL: "https://actions.example/token?v=1",
};
const identity = () => Response.json({ value: "identity-secret" });

async function request(
  answers: ((init: RequestInit) => Promise<Response> | Response)[],
  given: Record<string, string> = env,
) {
  const masked: string[] = [];
  const fetch = mock((_url: string, init: RequestInit) =>
    Promise.resolve(answers.shift()?.(init) ?? Response.error()),
  );
  const answer = await requestAppToken({
    apexUrl: "https://app.qawolf.com",
    env: given,
    fetch,
    mask: (secret) => void masked.push(secret),
    timeoutMs: 20,
  });
  return { answer, fetch, masked };
}

describe("requestAppToken", () => {
  it("proves which run it is, and hides both tokens", async () => {
    const { answer, fetch, masked } = await request([
      identity,
      () =>
        Response.json({ expiresAt: "2026-12-22T04:10:00Z", token: "ghs_1" }),
    ]);
    expect(answer).toEqual({
      app: "qa-wolf",
      expiresAt: "2026-12-22T04:10:00Z",
      token: "ghs_1",
      type: "app",
      wakesOnResolvedThreads: false,
    });
    expect(masked).toEqual(["identity-secret", "ghs_1"]);
    expect(fetch.mock.calls[0]?.[0]).toBe(
      "https://actions.example/token?v=1&audience=https%3A%2F%2Fapp.qawolf.com",
    );
    expect(fetch.mock.calls[1]?.[0]).toBe(
      "https://app.qawolf.com/api/v1/code-review/token?accepts=qa-wolf-code",
    );
    expect(
      new Headers(fetch.mock.calls[1]?.[1].headers).get("authorization"),
    ).toBe("Bearer identity-secret");
  });

  it("says when the token belongs to QA Wolf Code", async () => {
    const { answer } = await request([
      identity,
      () =>
        Response.json({
          app: "qa-wolf-code",
          expiresAt: "2026-12-22T04:10:00Z",
          token: "ghs_1",
        }),
    ]);
    expect(answer).toMatchObject({ app: "qa-wolf-code", token: "ghs_1" });
  });

  it("says when a resolved thread wakes the review", async () => {
    const { answer } = await request([
      identity,
      () =>
        Response.json({
          expiresAt: "2026-12-22T04:10:00Z",
          token: "ghs_1",
          wakesOnResolvedThreads: true,
        }),
    ]);
    expect(answer).toMatchObject({ wakesOnResolvedThreads: true });
  });

  it("hides the token of the app that approves too", async () => {
    const approver = { app: "qa-wolf-code", token: "ghs_2" };
    const { answer, masked } = await request([
      identity,
      () =>
        Response.json({
          app: "qa-wolf",
          approver,
          expiresAt: "2026-12-22T04:10:00Z",
          token: "ghs_1",
        }),
    ]);
    expect(answer).toMatchObject({ app: "qa-wolf", approver, token: "ghs_1" });
    expect(masked).toEqual(["identity-secret", "ghs_1", "ghs_2"]);
  });

  it.each([
    [
      404,
      "Neither the QA Wolf app nor the QA Wolf Code app is installed on this repository.",
    ],
    [401, "QA Wolf refused this workflow run (HTTP 401)."],
    [429, "QA Wolf is getting too many requests from this repository."],
    [503, "QA Wolf could not give a token (HTTP 503)."],
  ])("says why after HTTP %d", async (status, reason) => {
    const { answer } = await request([
      identity,
      () => Response.json({}, { status }),
    ]);
    expect(answer).toEqual({ reason, type: "unavailable" });
  });

  it("asks nobody when the job may not prove who it is", async () => {
    const { answer, fetch } = await request([], {});
    expect(JSON.stringify(answer)).toContain("id-token: write");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("stops waiting for QA Wolf", async () => {
    const never = ({ signal }: RequestInit) =>
      new Promise<Response>((_, reject) => {
        signal?.addEventListener("abort", () => reject(signal.reason as Error));
      });
    const { answer } = await request([identity, never]);
    expect(answer).toEqual({
      reason: "QA Wolf did not answer in time.",
      type: "unavailable",
    });
  });

  it("never repeats what an error or an answer said", async () => {
    const fails = () =>
      Promise.reject(Error("bad header Bearer identity-secret"));
    const odd = () => Response.json({ token: "ghs 1\n::set-env" });
    expect((await request([identity, fails])).answer).toEqual({
      reason: "QA Wolf could not be reached.",
      type: "unavailable",
    });
    expect((await request([identity, odd])).answer).toEqual({
      reason: "QA Wolf answered something unexpected.",
      type: "unavailable",
    });
  });
});
