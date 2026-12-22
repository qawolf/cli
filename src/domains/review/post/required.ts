import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import type { GitHubAnswer, GitHubClient } from "~/shell/github/types.js";

/** Stops the run with a message for the person who reads the log. */
export class PostingError extends Error {}

export function required<Data>(
  answer: GitHubAnswer<Data>,
  /** Completes "GitHub did not …". */
  doing: string,
): Data {
  if (answer.type === "ok") return answer.data;
  throw new PostingError(
    reviewPostMessages.refused(doing, answer.message, answer.status),
  );
}

/** Tries as the app first, then with the workflow's token where GitHub says no. */
export async function withEitherClient<Data>(
  clients: { posting: GitHubClient; workflow: GitHubClient | undefined },
  send: (client: GitHubClient) => Promise<GitHubAnswer<Data>>,
): Promise<GitHubAnswer<Data>> {
  const first = await send(clients.posting);
  const isRefused =
    first.type === "failed" && first.status !== 0 && first.status < 500;
  return isRefused && clients.workflow && clients.workflow !== clients.posting
    ? send(clients.workflow)
    : first;
}
