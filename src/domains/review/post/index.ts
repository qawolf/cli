import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import type { ReviewTask } from "~/core/review/task.js";
import type { CommandContext, CommandResult } from "~/shell/commandContext.js";
import { exitCodes } from "~/shell/exit.js";
import { createGitHubClient } from "~/shell/github/createGitHubClient.js";
import { makeWaitingTime, type WaitingTime } from "~/shell/github/rateLimit.js";
import type { GitHubClient } from "~/shell/github/types.js";
import { writeWorkflowLine } from "~/shell/github/writeWorkflowLine.js";

import { getClients } from "./getClients.js";
import { postLessons } from "./postLessons.js";
import { postMergeQueue } from "./postMergeQueue.js";
import { postThreadResolved } from "./postThreadResolved.js";
import { readRun } from "./readRun.js";
import { PostingError } from "./required.js";
import type { ReviewPostOptions } from "./openRun.js";
import { runAnswer } from "./runAnswer.js";
import { runReview } from "./runReview.js";
import { toLogLine } from "./toLogLine.js";

export type { ReviewPostOptions } from "./openRun.js";

export type ReviewPostDeps = {
  env: Record<string, string | undefined>;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  makeClient: (token: string) => GitHubClient;
  waitingTime: WaitingTime;
  /** Writes one raw line that the Actions runner reads. */
  writeLine: (line: string) => void;
};

export function makeDefaultPostDeps(): ReviewPostDeps {
  const { env } = process;
  const waitingTime = makeWaitingTime();
  const fetch: ReviewPostDeps["fetch"] = (url, init) =>
    globalThis.fetch(url, init);
  return {
    env,
    fetch,
    makeClient: (token) =>
      createGitHubClient({
        apiUrl: env["GITHUB_API_URL"],
        fetch,
        onRateLimit: (waitMs) =>
          writeWorkflowLine(
            toLogLine(reviewPostMessages.waitingForGitHub(waitMs)),
          ),
        token,
        waitingTime,
      }),
    waitingTime,
    writeLine: writeWorkflowLine,
  };
}

type Answer = { said: string; task: ReviewTask["type"] };

const isCommit = (value: string) => /^[0-9a-f]{40}$/.test(value);

async function postTask(
  { apiBaseUrl, fs }: CommandContext,
  options: ReviewPostOptions,
  { env, fetch, makeClient, waitingTime, writeLine }: ReviewPostDeps,
  reportProblem: (problem: string) => void,
): Promise<Answer> {
  const log = (text: string) => writeLine(toLogLine(text));
  const run = await readRun(env, fs);
  const { repository, serverUrl, task } = run;
  const answer = (said: string): Answer => ({ said, task: task.type });
  if (task.type === "skip") return answer(task.reason);

  // Empty when the review job failed before it knew which commit to read.
  const isKnown = isCommit(options.headSha);
  const mayBeEmpty =
    task.type === "thread-resolved" ||
    (task.type === "review" && options.headSha === "");
  const isAboutCommit = task.type !== "learn" && task.type !== "merge-queue";
  if (isAboutCommit && !isKnown && !mayBeEmpty)
    throw new PostingError(reviewPostMessages.badHeadSha);
  if (options.mergeBase && !isCommit(options.mergeBase))
    throw new PostingError(reviewPostMessages.badMergeBase);
  const clients = await getClients({
    apexUrl: apiBaseUrl,
    env,
    fetch,
    log,
    makeClient,
    waitingTime,
    writeCommand: writeLine,
  });
  const shared = { clients, fs, log, reportProblem, repository, serverUrl };
  if (task.type === "merge-queue")
    return answer(await postMergeQueue({ ...shared, ...task }));
  if (task.type === "learn")
    return answer(await postLessons({ ...shared, ...options, ...task }));
  if (task.type === "thread-resolved") {
    const input = { ...shared, options, run };
    return answer(await postThreadResolved(input, task.pullRequest));
  }
  if (task.type !== "review")
    return answer(await runAnswer({ ...shared, options, run, task }));
  const outcome = await runReview({ ...shared, ...task, options, run });
  return answer(
    outcome.type === "moved"
      ? outcome.reason
      : reviewPostMessages.posted(outcome.heading, outcome.url),
  );
}

/**
 * Job 2 of the review workflow. It trusts the result file only after it matches
 * the schema, and reads everything else from the event and from GitHub. A review
 * that found blocking problems is still a success here: the check carries that.
 */
export async function handleReviewPost(
  ctx: CommandContext,
  options: ReviewPostOptions,
  deps: ReviewPostDeps,
): Promise<CommandResult> {
  try {
    const problems: string[] = [];
    const { said, task } = await postTask(ctx, options, deps, (problem) =>
      problems.push(problem),
    );
    ctx.ui.output({ message: said, task }, said);
    if (problems.length === 0) return undefined;
    return {
      error: reviewPostMessages.incomplete(problems),
      exitCode: exitCodes.network,
    };
  } catch (error) {
    if (!(error instanceof PostingError)) throw error;
    return { error: error.message, exitCode: exitCodes.network };
  }
}
