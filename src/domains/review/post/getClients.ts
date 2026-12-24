import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { mergeTokenName } from "~/core/review/names.js";
import type { WaitingTime } from "~/shell/github/rateLimit.js";
import { requestAppToken } from "~/shell/github/requestAppToken.js";
import type { GitHubClient } from "~/shell/github/types.js";

import { PostingError } from "./required.js";
import type { Clients } from "./types.js";

export async function getClients({
  apexUrl,
  env,
  fetch,
  log,
  makeClient,
  waitingTime,
  writeCommand,
}: {
  apexUrl: string;
  env: Record<string, string | undefined>;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  log: (line: string) => void;
  makeClient: (token: string) => GitHubClient;
  waitingTime: WaitingTime;
  writeCommand: (command: string) => void;
}): Promise<Clients> {
  const stopWaiting = () => {
    waitingTime.leftMs = 0;
  };
  const mask = (secret: string) => writeCommand(`::add-mask::${secret}`);
  const workflowToken = env["GH_TOKEN"]?.trim();
  if (workflowToken) mask(workflowToken);
  const workflow = workflowToken ? makeClient(workflowToken) : undefined;
  const mergeToken = env[mergeTokenName]?.trim();
  if (mergeToken) mask(mergeToken);
  const merge = mergeToken ? makeClient(mergeToken) : undefined;
  const answer = await requestAppToken({ apexUrl, env, fetch, mask });
  if (answer.type === "app") {
    log(reviewPostMessages.appToken(answer.app));
    return {
      merge,
      posting: makeClient(answer.token),
      postsAs: answer.app,
      stopWaiting,
      workflow,
    };
  }
  if (workflow === undefined)
    throw new PostingError(`${answer.reason} ${reviewPostMessages.noToken}`);
  log(reviewPostMessages.fallbackToken(answer.reason));
  return {
    merge,
    posting: workflow,
    postsAs: "github-actions",
    stopWaiting,
    workflow,
  };
}
