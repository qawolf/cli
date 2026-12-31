import { z } from "zod";

import { isTimeoutError } from "~/core/errors.js";

const audience = "https://app.qawolf.com";
const secret = z.string().regex(/^\S+$/);
const identitySchema = z.object({ value: secret });

export type ActionsIdentityAnswer =
  | { identity: string; type: "ok" }
  | { reason: string; type: "unavailable" };

export async function requestActionsIdentity({
  env,
  fetch,
  mask,
  signal,
}: {
  env: Record<string, string | undefined>;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  mask: (secret: string) => void;
  signal: AbortSignal;
}): Promise<ActionsIdentityAnswer> {
  const requestUrl = env["ACTIONS_ID_TOKEN_REQUEST_URL"];
  const requestToken = env["ACTIONS_ID_TOKEN_REQUEST_TOKEN"];
  if (!requestUrl || !requestToken) {
    return {
      reason:
        "This job can't prove to QA Wolf who it is. Give it the permission id-token: write.",
      type: "unavailable",
    };
  }
  try {
    const url = new URL(requestUrl);
    url.searchParams.set("audience", audience);
    const proof = await fetch(url.href, {
      headers: { Authorization: `Bearer ${requestToken}` },
      signal,
    });
    if (!proof.ok) {
      return {
        reason: `GitHub gave this run no identity token (HTTP ${proof.status}).`,
        type: "unavailable",
      };
    }
    const identity = identitySchema.parse(await proof.json()).value;
    mask(identity);
    return { identity, type: "ok" };
  } catch (error) {
    if (isTimeoutError(error)) {
      return {
        reason: "GitHub did not answer in time.",
        type: "unavailable",
      };
    }
    return {
      reason:
        error instanceof z.ZodError || error instanceof SyntaxError
          ? "GitHub answered something unexpected."
          : "GitHub could not be reached.",
      type: "unavailable",
    };
  }
}
