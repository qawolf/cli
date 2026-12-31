import { reviewPrepareMessages } from "~/core/messages/reviewPrepare.js";
import { pickTask, type ReviewTask } from "~/core/review/task.js";
import type { Fs } from "~/shell/fs.js";

import { PrepareFailure } from "./failure.js";
import type { RunnerEnv } from "./runnerEnv.js";

export type AgentTask = Extract<
  ReviewTask,
  { type: "fix-all" | "learn" | "reply" | "review" }
>;

/** Which tasks need the agent. */
export function agentTaskOf(
  task: ReviewTask,
): AgentTask | { reason: string; type: "nothing" } {
  switch (task.type) {
    case "fix-all":
    case "learn":
    case "reply":
    case "review":
      return task;
    case "skip":
      return { reason: task.reason, type: "nothing" };
    case "thread-resolved":
      return {
        reason: "A resolved thread changes nothing in the code.",
        type: "nothing",
      };
    case "merge-queue":
      return {
        reason: "The merge queue reuses the pull request's own result.",
        type: "nothing",
      };
  }
}

export async function readTask(fs: Fs, runner: RunnerEnv): Promise<ReviewTask> {
  const path = runner.GITHUB_EVENT_PATH;
  let payload: unknown;
  try {
    payload = JSON.parse(await fs.readFile(path));
  } catch {
    throw new PrepareFailure(reviewPrepareMessages.badEvent(path));
  }
  const eventName = runner.GITHUB_EVENT_NAME;
  try {
    return pickTask({
      eventName,
      payload,
      repository: runner.GITHUB_REPOSITORY,
    });
  } catch {
    throw new PrepareFailure(reviewPrepareMessages.unknownEvent(eventName));
  }
}
