import { z } from "zod";

import type { Summary } from "~/domains/review/pullRequest/readSummary.js";

import { required, withEitherClient } from "./required.js";
import type { PostContext } from "./types.js";

const commentSchema = z.object({ html_url: z.string(), id: z.number() });

/** Edits the one comment, or writes it when there is none. Answers where it is. */
export async function writeSummary(
  { clients, links, repositoryPath }: PostContext,
  existing: Summary | undefined,
  body: string,
): Promise<{ commentId: number; url: string }> {
  if (existing) {
    const { commentId } = existing;
    const url = `${links.serverUrl}/${links.repository}/pull/${links.pullRequest}#issuecomment-${commentId}`;
    if (existing.body === body) return { commentId, url };
    // The first run may have posted as github-actions, before the app was there.
    const edited = await withEitherClient(clients, (client) =>
      client.request(commentSchema, {
        body: { body },
        method: "PATCH",
        path: `${repositoryPath}/issues/comments/${commentId}`,
      }),
    );
    const isGone =
      edited.type === "failed" && [403, 404].includes(edited.status);
    if (!isGone) {
      required(edited, "edit the summary");
      return { commentId, url };
    }
  }
  const { html_url: url, id } = required(
    await clients.posting.request(commentSchema, {
      body: { body },
      method: "POST",
      path: `${repositoryPath}/issues/${links.pullRequest}/comments`,
    }),
    "post the summary",
  );
  return { commentId: id, url };
}
