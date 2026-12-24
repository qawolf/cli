import { createGitHubClient } from "./createGitHubClient.js";
import type { WaitingTime } from "./rateLimit.js";
import type { GitHubClient } from "./types.js";

export type FakeCall = {
  body: unknown;
  method: string;
  path: string;
  query: Record<string, string>;
};

type FakeAnswer = { body?: unknown; status?: number };
type Handler = FakeAnswer | ((call: FakeCall) => FakeAnswer);

/**
 * A GitHub for tests. Handlers are keyed by method and path, such as
 * `GET /repos/acme/shop/pulls/12`. A call with no handler answers 404 and is
 * still recorded, so a test can assert on everything that was sent.
 */
export function makeFakeGitHub(
  handlers: Record<string, Handler>,
  {
    onWait,
    waitingTime,
  }: {
    onWait?: (() => void) | undefined;
    waitingTime?: WaitingTime | undefined;
  } = {},
): {
  calls: FakeCall[];
  client: GitHubClient;
  /** The calls that changed something. */
  writes: () => FakeCall[];
} {
  const calls: FakeCall[] = [];
  const client = createGitHubClient({
    fetch: (href, init) => {
      const url = new URL(href);
      const call: FakeCall = {
        body:
          typeof init.body === "string"
            ? (JSON.parse(init.body) as unknown)
            : undefined,
        method: init.method ?? "GET",
        path: url.pathname,
        query: Object.fromEntries(url.searchParams),
      };
      calls.push(call);
      const handler = handlers[`${call.method} ${call.path}`];
      const answer: FakeAnswer =
        typeof handler === "function"
          ? handler(call)
          : (handler ?? { body: { message: "Not Found" }, status: 404 });
      const status = answer.status ?? 200;
      return Promise.resolve(
        status === 204
          ? new Response(undefined, { status })
          : Response.json(answer.body ?? {}, { status }),
      );
    },
    sleep: () => {
      onWait?.();
      return Promise.resolve();
    },
    token: "test-token",
    ...(waitingTime ? { waitingTime } : {}),
  });
  return {
    calls,
    client,
    writes: () => calls.filter(({ method }) => method !== "GET"),
  };
}
