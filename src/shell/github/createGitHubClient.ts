import { z } from "zod";

import { errorMessage } from "~/core/errors.js";
import { sleep as defaultSleep } from "~/core/sleep.js";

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
  sleep?: (ms: number) => Promise<void>;
  token: string;
};

const pageSize = 100;
const maxPages = 30;
const readAttempts = 3;
function shouldRetry(answer: RawAnswer): boolean {
  return (
    answer.type === "failed" && (answer.status === 0 || answer.status >= 500)
  );
}

export function createGitHubClient({
  apiUrl = "https://api.github.com",
  fetch,
  sleep = defaultSleep,
  token,
}: Deps): GitHubClient {
  async function sendOnce(request: GitHubRequest): Promise<RawAnswer> {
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
      return await readAnswer(response);
    } catch (error) {
      return { message: errorMessage(error), status: 0, type: "failed" };
    }
  }

  /** Only a read is sent again: a write that timed out may have happened. */
  async function send(request: GitHubRequest): Promise<RawAnswer> {
    const attempts = (request.method ?? "GET") === "GET" ? readAttempts : 1;
    let answer = await sendOnce(request);
    for (let tried = 1; tried < attempts && shouldRetry(answer); tried += 1) {
      await sleep(500 * 2 ** tried);
      answer = await sendOnce(request);
    }
    return answer;
  }

  return {
    async graphql(schema, query, variables) {
      const answer = await send({
        body: { query, variables },
        method: "POST",
        path: "/graphql",
      });
      return parseAnswer(schema, unwrapGraphql(answer));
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
