import { z } from "zod";

import { errorMessage } from "~/core/errors.js";
import { sleep as defaultSleep } from "~/core/sleep.js";

import {
  chooseRateLimitWait,
  type GitHubReply,
  isRateLimited,
  makeWaitingTime,
  rateLimitedStatus,
  type WaitingTime,
} from "./rateLimit.js";
import {
  parseAnswer,
  type RawAnswer,
  readAnswer,
  unwrapGraphql,
} from "./readAnswer.js";
import type { GitHubClient, GitHubRequest } from "./types.js";

type Deps = {
  apiUrl?: string | undefined;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  onRateLimit?: (waitMs: number) => void;
  sleep?: (ms: number) => Promise<void>;
  token: string;
  waitingTime?: WaitingTime;
};

const pageSize = 100;
const maxPages = 30;
const readAttempts = 3;
const graphqlPath = "/graphql";

function shouldRetry(answer: RawAnswer): boolean {
  return (
    answer.type === "failed" && (answer.status === 0 || answer.status >= 500)
  );
}

export function createGitHubClient({
  apiUrl = "https://api.github.com",
  fetch,
  onRateLimit,
  sleep = defaultSleep,
  token,
  waitingTime = makeWaitingTime(),
}: Deps): GitHubClient {
  async function sendOnce(request: GitHubRequest): Promise<GitHubReply> {
    const url = new URL(`${apiUrl}${request.path}`);
    for (const [name, value] of Object.entries(request.query ?? {}))
      url.searchParams.set(name, String(value));
    try {
      const response = await fetch(url.href, {
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "User-Agent": "qawolf-cli",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        method: request.method ?? "GET",
        ...(request.body === undefined
          ? {}
          : { body: JSON.stringify(request.body) }),
      });
      const answer = await readAnswer(response);
      return {
        answer: request.path === graphqlPath ? unwrapGraphql(answer) : answer,
        headers: response.headers,
      };
    } catch (error) {
      return {
        answer: { message: errorMessage(error), status: 0, type: "failed" },
        headers: new Headers(),
      };
    }
  }

  async function sendWithinRateLimit({
    request,
    retries,
  }: {
    request: GitHubRequest;
    retries: number;
  }): Promise<RawAnswer> {
    const reply = await sendOnce(request);
    if (reply.answer.type === "ok" || !isRateLimited(reply))
      return reply.answer;
    const waitMs = chooseRateLimitWait({
      headers: reply.headers,
      leftMs: waitingTime.leftMs,
      now: Date.now(),
      retries,
    });
    if (waitMs === undefined)
      return { ...reply.answer, status: rateLimitedStatus };
    waitingTime.leftMs -= waitMs;
    onRateLimit?.(waitMs);
    await sleep(waitMs);
    return sendWithinRateLimit({ request, retries: retries + 1 });
  }

  /** Only a read is sent again: a write that timed out may have happened. */
  async function send(request: GitHubRequest): Promise<RawAnswer> {
    const attempts = (request.method ?? "GET") === "GET" ? readAttempts : 1;
    let answer = await sendWithinRateLimit({ request, retries: 0 });
    for (let tried = 1; tried < attempts && shouldRetry(answer); tried += 1) {
      await sleep(500 * 2 ** tried);
      answer = await sendWithinRateLimit({ request, retries: 0 });
    }
    return answer;
  }

  return {
    async graphql(schema, query, variables) {
      const answer = await send({
        body: { query, variables },
        method: "POST",
        path: graphqlPath,
      });
      return parseAnswer(schema, answer);
    },
    async list(schema, { path, query }) {
      const items = [];
      for (let page = 1; page <= maxPages; page += 1) {
        const answer = parseAnswer(
          z.array(schema),
          await send({ path, query: { ...query, page, per_page: pageSize } }),
        );
        if (answer.type === "failed") return answer;
        items.push(...answer.data);
        if (answer.data.length < pageSize) break;
      }
      return { data: items, type: "ok" };
    },
    async request(schema, request) {
      return parseAnswer(schema, await send(request));
    },
  };
}
