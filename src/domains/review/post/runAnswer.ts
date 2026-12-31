import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { explainKeyProblem } from "~/core/review/keyProblem.js";
import { type AnswerResult, parseAnswerResult } from "~/core/review/result.js";
import type { ReviewTask } from "~/core/review/task.js";
import {
  notReviewedYet,
  reviewOf,
} from "~/domains/review/pullRequest/findRequest.js";
import { reasonToSkip } from "~/domains/review/pullRequest/reasonToSkip.js";

import { conclude } from "./conclude.js";
import type { Conclusion } from "./conclusion.js";
import type { PostOutcome } from "./finish.js";
import { openRun, type RunInput } from "./openRun.js";
import { postFixAll } from "./postFixAll.js";
import { postReply } from "./postReply.js";
import { readSkillRules } from "./readSkillRules.js";
import { PostingError } from "./required.js";
import type { PostContext, ReviewInputs } from "./types.js";

export type Answer = AnswerResult["answers"][number];

/** What answering a reply and fixing all suggestions share. */
export type AnswerRequest = {
  /** Makes everything match the findings again, from what the last review said. */
  concludeWith: (
    change: Pick<Conclusion, "findings" | "fix">,
  ) => Promise<PostOutcome>;
  context: PostContext;
  inputs: ReviewInputs;
  onlyPeopleChange: readonly string[];
  /** Throws when the agent left nothing to use. */
  readAnswers: () => Promise<Answer[]>;
  review: NonNullable<ReturnType<typeof reviewOf>>;
};

async function readAnswers({ fs, options }: RunInput): Promise<Answer[]> {
  if (!(await fs.pathExists(options.resultFile)))
    throw new PostingError(
      reviewPostMessages.noAnswer(
        explainKeyProblem(options.keyProblem) ?? reviewPostMessages.noResult,
      ),
    );
  const parsed = parseAnswerResult(await fs.readFile(options.resultFile));
  if (parsed.type === "invalid")
    throw new PostingError(
      reviewPostMessages.noAnswer(reviewPostMessages.badResult(parsed.reason)),
    );
  return parsed.result.answers;
}

/** Answers without a new review of the code, so only for a commit that has one. */
export async function runAnswer({
  task,
  ...input
}: RunInput & {
  task: Extract<ReviewTask, { type: "fix-all" | "reply" | "thread-resolved" }>;
}): Promise<string> {
  const opened = await openRun(
    input,
    task.pullRequest,
    task.type === "fix-all" ? [task.tickedBy] : [],
  );
  if (opened.type === "moved") return opened.reason;
  const { inputs, readMove } = opened;
  const { headSha } = opened.context.links;
  const { mergeBase } = opened.context;
  const skipped = reasonToSkip(inputs.pullRequest);
  if (skipped !== undefined) return skipped;
  const { baseRef } = inputs.pullRequest;
  const review = reviewOf(inputs.summary, { baseRef, headSha, mergeBase });
  if (review === undefined) return notReviewedYet.reason;
  const { skillFile, ...rules } = await readSkillRules(opened.context);
  const context = {
    ...opened.context,
    links: { ...opened.context.links, skillFile },
    mergeBase: review.reviewedMergeBase,
  };
  const request: AnswerRequest = {
    concludeWith: (change) =>
      conclude(context, inputs, {
        ...rules,
        ...change,
        lastLook: review.lastLook,
        mayApprove: input.options.approve,
        readMove,
        verdict: review.verdict,
      }),
    context,
    inputs,
    onlyPeopleChange: rules.skillPaths,
    readAnswers: () => readAnswers(input),
    review,
  };
  switch (task.type) {
    case "reply":
      return postReply(request, task.commentId);
    case "fix-all":
      return postFixAll(request, task);
    case "thread-resolved": {
      const outcome = await request.concludeWith({ findings: review.findings });
      return outcome.type === "moved"
        ? outcome.reason
        : reviewPostMessages.posted(outcome.heading, outcome.url);
    }
  }
}
