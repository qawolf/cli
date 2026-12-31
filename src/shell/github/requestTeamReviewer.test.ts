import { describe, expect, it, mock } from "bun:test";

import { requestTeamReviewer } from "./requestTeamReviewer.js";

const env = {
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: "request-secret",
  ACTIONS_ID_TOKEN_REQUEST_URL: "https://actions.example/token?v=1",
};
const identity = () => Response.json({ value: "identity-secret" });

async function send(
  answers: ((init: RequestInit) => Promise<Response> | Response)[],
  given: Record<string, string> = env,
) {
  const masked: string[] = [];
  const fetch = mock((_url: string, init: RequestInit) =>
    Promise.resolve(answers.shift()?.(init) ?? Response.error()),
  );
  const answer = await requestTeamReviewer({
    apexUrl: "https://app.qawolf.com",
    env: given,
    fetch,
    mask: (secret) => void masked.push(secret),
    pullNumber: 42,
    team: "wizards",
    timeoutMs: 20,
  });
  return { answer, fetch, masked };
}

describe("requestTeamReviewer", () => {
  it("sends the OIDC token, pull number, and team slug to QA Wolf and masks the identity token", async () => {
    const { answer, fetch, masked } = await send([
      identity,
      () => Response.json({ app: "qa-wolf-code", requested: true }),
    ]);

    expect(answer).toEqual({ type: "ok" });
    expect(masked).toEqual(["identity-secret"]);
    expect(fetch.mock.calls[1]?.[0]).toBe(
      "https://app.qawolf.com/api/v1/code-review/team-reviewer?accepts=qa-wolf-code",
    );
    expect(
      new Headers(fetch.mock.calls[1]?.[1].headers).get("authorization"),
    ).toBe("Bearer identity-secret");
    expect(fetch.mock.calls[1]?.[1].body).toBe(
      JSON.stringify({ pullNumber: 42, team: "wizards" }),
    );
  });

  it("returns the GitHub refusal message and status on HTTP 422", async () => {
    const { answer } = await send([
      identity,
      () =>
        Response.json(
          {
            error: "github_refused",
            message: "Reviews may only be requested from collaborators.",
          },
          { status: 422 },
        ),
    ]);

    expect(answer).toEqual({
      message: "Reviews may only be requested from collaborators.",
      status: 422,
      type: "error",
    });
  });

  it("returns unsupported when the endpoint does not exist yet or OIDC is unavailable", async () => {
    const missingRoute = await send([
      identity,
      () => new Response("Not Found", { status: 404 }),
    ]);
    const noOidc = await send([], {});

    expect(missingRoute.answer).toEqual({ type: "unsupported" });
    expect(noOidc.answer).toEqual({ type: "unsupported" });
  });

  it("waits and retries on HTTP 429 when Retry-After fits in waitingTime", async () => {
    const waited: number[] = [];
    const waitingTime = { leftMs: 10_000 };
    const fetch = mock(() => {
      const next = responses.shift();
      return Promise.resolve(next ? next() : Response.error());
    });
    const responses = [
      identity,
      () =>
        Response.json(
          { error: "rate_limited", message: "Too many calls." },
          { headers: { "Retry-After": "2" }, status: 429 },
        ),
      identity,
      () => Response.json({ app: "qa-wolf-code", requested: true }),
    ];

    const answer = await requestTeamReviewer({
      apexUrl: "https://app.qawolf.com",
      env,
      fetch,
      mask: () => undefined,
      pullNumber: 42,
      sleep: async (ms) => {
        waited.push(ms);
      },
      team: "wizards",
      timeoutMs: 20,
      waitingTime,
    });

    expect(answer).toEqual({ type: "ok" });
    expect(waited).toEqual([2000]);
    expect(waitingTime.leftMs).toBe(8000);
  });

  it("returns status 0 on timeout or network failure", async () => {
    const never = ({ signal }: RequestInit) =>
      new Promise<Response>((_, reject) => {
        signal?.addEventListener("abort", () => reject(signal.reason as Error));
      });
    const timedOut = await send([identity, never]);
    const failed = await send([
      identity,
      () => Promise.reject(Error("bad header Bearer identity-secret")),
    ]);

    expect(timedOut.answer).toEqual({
      message: "QA Wolf did not answer in time.",
      status: 0,
      type: "error",
    });
    expect(failed.answer).toEqual({
      message: "QA Wolf could not be reached.",
      status: 0,
      type: "error",
    });
  });
});
