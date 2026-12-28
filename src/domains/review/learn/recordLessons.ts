import { z } from "zod";

import { addLessons, tallyLessons } from "~/core/review/learn/lessons.js";
import { lessonLabel } from "~/core/review/names.js";
import type { LearnResult } from "~/core/review/result.js";
import { type ReviewState, replaceStateBlock } from "~/core/review/state.js";
import { ensureLabel } from "~/domains/review/pullRequest/ensureLabel.js";
import {
  readSummary,
  type Summary,
} from "~/domains/review/pullRequest/readSummary.js";
import type { GitHubAnswer, GitHubClient } from "~/shell/github/types.js";

import type { LessonOutcome } from "./openLessonPullRequest.js";
import { openReadyLessons } from "./openReadyLessons.js";
import { readPendingLessons } from "./readPendingLessons.js";

export type LearnOutcome =
  /** `recorded` is how many lessons this run added to the pull request. */
  | { recorded: number; rules: LessonOutcome[]; type: "done" }
  | { reason: string; recorded: number; type: "failed" };

type Input = {
  pullRequest: number;
  repository: string;
  /** No lessons is fine: it still opens a rule that was waiting. */
  result: LearnResult;
  reviewGitHub: GitHubClient;
  workflowGitHub: GitHubClient;
};

/** Changes only what isn't there yet, so a second run finishes what a first one couldn't. */
async function saveLessons(
  { pullRequest, repository, reviewGitHub: github }: Input,
  { body, commentId }: Summary,
  { added, state }: { added: number; state: ReviewState },
): Promise<GitHubAnswer<unknown>> {
  const issues = `/repos/${repository}/issues`;
  if (added > 0) {
    const saved = await github.request(z.unknown(), {
      body: { body: replaceStateBlock(body, state) },
      method: "PATCH",
      path: `${issues}/comments/${String(commentId)}`,
    });
    if (saved.type === "failed") return saved;
  }
  const path = `${issues}/${String(pullRequest)}/labels`;
  const labels = await github.list(z.object({ name: z.string() }), { path });
  if (labels.type === "failed") return labels;
  if (labels.data.some(({ name }) => name === lessonLabel)) return labels;
  await ensureLabel({
    github,
    label: {
      color: "8250df",
      description: "The code review learned from the answers on it",
      name: lessonLabel,
    },
    repositoryPath: `/repos/${repository}`,
  });
  return github.request(z.unknown(), {
    body: { labels: [lessonLabel] },
    method: "POST",
    path,
  });
}

export async function recordLessons(input: Input): Promise<LearnOutcome> {
  const { pullRequest, repository, result, reviewGitHub: github } = input;
  const failed = (reason: string, recorded = 0): LearnOutcome => ({
    reason,
    recorded,
    type: "failed",
  });

  const pending = await readPendingLessons({ github, repository });
  if (pending.type === "failed")
    return failed(`GitHub didn't give the earlier lessons: ${pending.message}`);
  const read = await readSummary({ github, number: pullRequest, repository });
  if (read.type === "failed")
    return failed(`GitHub didn't give the comments: ${read.message}`);
  const summary = read.data;
  const before = summary?.state;
  if (before === undefined && result.lessons.length > 0)
    return failed(
      "The review's comment is gone from the pull request, so its lessons can't be kept.",
    );

  const others = pending.data.filter(
    (held) => held.pullRequest !== pullRequest,
  );
  const own = before?.lessons ?? [];
  const known = tallyLessons([...others, { lessons: own, pullRequest }]);
  const state = before && addLessons(before, result, known);
  const recorded = (state?.lessons.length ?? 0) - own.length;
  if (summary && state && state.lessons.length > 0) {
    const saved = await saveLessons(input, summary, {
      added: recorded,
      state,
    });
    if (saved.type === "failed")
      return failed(`GitHub didn't save the lessons: ${saved.message}`);
  }
  const rules = await openReadyLessons(
    input,
    tallyLessons([...others, { lessons: state?.lessons ?? [], pullRequest }]),
  );
  return rules.type === "failed"
    ? failed(rules.message, recorded)
    : { recorded, rules: rules.data, type: "done" };
}
