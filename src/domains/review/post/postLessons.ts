import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { explainKeyProblem } from "~/core/review/keyProblem.js";
import { type LearnResult, parseLearnResult } from "~/core/review/result.js";
import type { LessonOutcome } from "~/domains/review/learn/openLessonPullRequest.js";
import { recordLessons } from "~/domains/review/learn/recordLessons.js";
import type { Fs } from "~/shell/fs.js";

import { PostingError } from "./required.js";
import type { Clients } from "./types.js";

const nothingLearned: LearnResult = { lessons: [], version: 1 };

function describe(rule: LessonOutcome): { isProblem: boolean; text: string } {
  switch (rule.type) {
    case "opened": {
      const { notReviewed, url } = rule;
      const opened = reviewPostMessages.ruleOpened(url);
      if (notReviewed === undefined) return { isProblem: false, text: opened };
      const { pullRequest, ...refusal } = notReviewed;
      return {
        isProblem: true,
        text: `${opened} ${reviewPostMessages.reviewNotStarted(pullRequest, refusal)}`,
      };
    }
    case "branch-ready":
      return {
        isProblem: false,
        text: reviewPostMessages.ruleReady(rule.compareUrl, rule.reason),
      };
    case "waiting":
      return {
        isProblem: false,
        text: reviewPostMessages.ruleWaiting(rule.check),
      };
    case "failed":
      return {
        isProblem: true,
        text: reviewPostMessages.ruleFailed(rule.check, rule.reason),
      };
  }
}

/**
 * Keeps what a closed pull request taught. It also runs when the agent had
 * nothing to read, because a rule that was waiting may have its place now.
 */
export async function postLessons({
  clients,
  fs,
  keyProblem,
  pullRequest,
  reportProblem,
  repository,
  resultFile,
}: {
  clients: Pick<Clients, "posting" | "workflow">;
  fs: Pick<Fs, "pathExists" | "readFile">;
  keyProblem?: string;
  pullRequest: number;
  reportProblem: (problem: string) => void;
  repository: string;
  resultFile: string;
}): Promise<string> {
  let result = nothingLearned;
  if (await fs.pathExists(resultFile)) {
    const parsed = parseLearnResult(await fs.readFile(resultFile));
    if (parsed.type === "invalid")
      throw new PostingError(reviewPostMessages.badResult(parsed.reason));
    ({ result } = parsed);
  } else {
    const problem = explainKeyProblem(keyProblem);
    if (problem !== undefined) reportProblem(problem);
  }
  const outcome = await recordLessons({
    pullRequest,
    repository,
    result,
    reviewGitHub: clients.posting,
    workflowGitHub: clients.workflow ?? clients.posting,
  });
  if (outcome.type === "failed")
    throw new PostingError(reviewPostMessages.learnFailed(outcome.reason));
  const said = [reviewPostMessages.learned(outcome.recorded)];
  for (const { isProblem, text } of outcome.rules.map(describe)) {
    if (isProblem) reportProblem(text);
    else said.push(text);
  }
  return said.join("\n");
}
