import { mock } from "bun:test";
import superjson from "superjson";

import type { AuthCommandContext } from "~/shell/commandContext.js";
import { makeAuthCtx } from "~/shell/commandContext.testUtils.js";
import type { OutputMode } from "~/shell/ui/env.js";
import { createPlatformClient } from "~/shell/platform/createPlatformClient.js";

type Reply = { status: number; body: unknown };

export const answer = (value: unknown): Reply => ({
  body: { result: { data: superjson.serialize(value) } },
  status: 200,
});

export const refusal = (message: string): Reply => ({
  body: { error: { json: { code: -32600, message } } },
  status: 400,
});

const inputOf = (url: URL): unknown => {
  const encoded = url.searchParams.get("input");
  return encoded === null ? undefined : superjson.parse(encoded);
};

export function evidenceServer({
  mode = "json",
  replies,
}: {
  mode?: OutputMode;
  replies: Record<string, Reply>;
}): {
  ctx: AuthCommandContext;
  printed: () => [data: unknown, text: string];
  requests: () => { input: unknown; path: string }[];
} {
  const requests: { input: unknown; path: string }[] = [];
  const serve = async (address: string | URL | Request): Promise<Response> => {
    const url = new URL(address instanceof Request ? address.url : address);
    const path = url.pathname.replace(/^\/api\/trpc\/public\./, "");
    requests.push({ input: inputOf(url), path });
    const reply = replies[path] ?? refusal(`No procedure found on ${path}`);
    return new Response(JSON.stringify(reply.body), {
      headers: { "content-type": "application/json" },
      status: reply.status,
    });
  };
  const fetch: typeof globalThis.fetch = Object.assign(serve, {
    preconnect: globalThis.fetch.preconnect,
  });
  const { ctx } = makeAuthCtx(mode);
  const output = mock((_data: unknown, _text: string) => {});
  return {
    ctx: {
      ...ctx,
      ui: { ...ctx.ui, output },
      platformClient: createPlatformClient("qawolf_key", {
        baseUrl: "https://app.qawolf.com",
        fetch,
        sleep: async () => {},
      }),
    },
    printed: () => {
      const [call] = output.mock.calls;
      if (!call) throw new Error("Nothing was printed.");
      return call;
    },
    requests: () => requests,
  };
}
