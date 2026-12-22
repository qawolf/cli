import { buildLearnPrompt } from "~/core/review/learn/buildLearnPrompt.js";
import { tallyLessons } from "~/core/review/learn/lessons.js";
import { lessonBranchPrefix } from "~/core/review/names.js";
import type { PullRequestRef } from "~/domains/review/pullRequest/types.js";

import { readPendingLessons } from "./readPendingLessons.js";
import {
  readPullRequestStory,
  type StoryRead,
} from "./readPullRequestStory.js";

const soundsLikeFix =
  /\b(?:bug|broke|broken|defect|fix|fixed|fixes|hotfix|incident|regress\w*|revert\w*)\b/i;

export type LearnPreparation =
  | {
      /** Text of others. Only the names of these files are ours. */
      files: { content: string; path: string }[];
      headSha: string;
      prompt: string;
      type: "ready";
    }
  | { reason: string; type: "failed" }
  | { reason: string; type: "nothing" };

function whyNothing({
  pullRequest,
  state,
  story,
}: StoryRead): string | undefined {
  if (!pullRequest.hasHeadInThisRepository)
    return "The pull request is from a fork.";
  if (pullRequest.headRef.startsWith(lessonBranchPrefix))
    return "The pull request is a lesson itself.";
  if (state === undefined)
    return "The review never commented on this pull request.";
  const { comments, description, findings, title } = story;
  const hasEvidence =
    comments.length > 0 ||
    findings.some(
      ({ replies, status }) =>
        replies.length > 0 || status === "answered" || status === "disputed",
    ) ||
    (story.merged && soundsLikeFix.test(`${title}\n${description}`));
  return hasEvidence
    ? undefined
    : "Nobody answered a finding or commented, and it doesn't look like a fix.";
}

const asJson = (value: unknown) => `${JSON.stringify(value, undefined, 2)}\n`;

export async function prepareLearn({
  folder,
  ref,
  resultFile,
}: {
  /** Absolute, and outside the checkout. */
  folder: string;
  ref: PullRequestRef;
  resultFile: string;
}): Promise<LearnPreparation> {
  const { number: pullRequest, repository } = ref;
  const read = await readPullRequestStory(ref);
  if (read.type === "failed")
    return {
      reason: `GitHub didn't give the pull request: ${read.message}`,
      type: "failed",
    };
  const { diff, state, story } = read.data;
  const reason = whyNothing(read.data);
  if (reason !== undefined) return { reason, type: "nothing" };

  const pending = await readPendingLessons(ref);
  if (pending.type === "failed")
    return {
      reason: `GitHub didn't give the earlier lessons: ${pending.message}`,
      type: "failed",
    };
  const known = tallyLessons([
    ...pending.data,
    { lessons: state?.lessons ?? [], pullRequest },
  ]).map(({ check, id, taughtBy }) => ({
    check,
    id,
    pullRequests: taughtBy.length,
  }));

  const diffFile = `${folder}/change.diff`;
  const lessonsFile = `${folder}/known-lessons.json`;
  const storyFile = `${folder}/pull-request.json`;
  return {
    files: [
      { content: diff, path: diffFile },
      { content: asJson(known), path: lessonsFile },
      { content: asJson(story), path: storyFile },
    ],
    headSha: read.data.pullRequest.headSha,
    prompt: buildLearnPrompt({
      diffFile,
      lessonsFile,
      resultFile,
      storyFile,
      subject: `pull request #${String(pullRequest)} in ${repository}`,
    }),
    type: "ready",
  };
}
