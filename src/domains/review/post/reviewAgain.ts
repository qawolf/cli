import { z } from "zod";

import { reviewAgainMessages } from "~/core/messages/reviewAgain.js";
import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { shortCommit } from "~/core/review/render/links.js";
import { asksForReview } from "~/core/review/reviewRequest.js";
import { startReview } from "~/domains/review/fix/startReview.js";
import { readWhoCanPush } from "~/domains/review/pullRequest/readPeople.js";
import { readPullRequest } from "~/domains/review/pullRequest/readPullRequest.js";
import { readSummary } from "~/domains/review/pullRequest/readSummary.js";
import { reasonToSkip } from "~/domains/review/pullRequest/reasonToSkip.js";

import { PostingError, required } from "./required.js";
import type { Clients } from "./types.js";

export type AskingComment = {
  author: string;
  body: string;
  isByBot: boolean;
  pullRequest: number;
};

export async function reviewAgain({
  clients: { posting, workflow },
  comment: { author, body, isByBot, pullRequest },
  repository,
  runUrl,
  serverUrl,
}: {
  clients: Pick<Clients, "posting" | "workflow">;
  comment: AskingComment;
  repository: string;
  runUrl: string;
  serverUrl: string;
}): Promise<string> {
  if (isByBot || !asksForReview(body)) return reviewAgainMessages.notAsked;
  const ref = { github: posting, number: pullRequest, repository };
  const canPush = required(
    await readWhoCanPush({ ...ref, logins: [author] }),
    "say who can push",
  );
  if (!canPush.has(author)) return reviewAgainMessages.cantPush;

  const answer = async (text: string) => {
    required(
      await posting.request(z.unknown(), {
        body: { body: text },
        method: "POST",
        path: `/repos/${repository}/issues/${pullRequest}/comments`,
      }),
      "post the answer",
    );
    return text;
  };
  const found = required(await readPullRequest(ref), "show the pull request");
  const reason = reasonToSkip(found);
  if (reason !== undefined) return answer(reviewAgainMessages.skipped(reason));

  if (workflow === undefined)
    throw new PostingError(reviewPostMessages.noToken);
  const started = await startReview({
    github: workflow,
    pullRequest,
    repository,
  });
  if (started.type === "failed") {
    await answer(reviewAgainMessages.notStarted(runUrl));
    throw new PostingError(
      reviewPostMessages.reviewNotStarted(pullRequest, started),
    );
  }
  const summary = required(
    await readSummary(ref),
    "list the pull request's comments",
  );
  return answer(
    reviewAgainMessages.started({
      commit: shortCommit(found.headSha),
      summaryUrl:
        summary &&
        `${serverUrl}/${repository}/pull/${pullRequest}#issuecomment-${summary.commentId}`,
    }),
  );
}
