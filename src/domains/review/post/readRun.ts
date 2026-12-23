import { z } from "zod";

import { errorMessage } from "~/core/errors.js";
import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { pickTask, type ReviewTask } from "~/core/review/task.js";
import type { Fs } from "~/shell/fs.js";

import { PostingError } from "./required.js";

export type Run = {
  repository: string;
  runId: string;
  runUrl: string;
  serverUrl: string;
  task: ReviewTask;
};

/** Reads what started this run from GitHub's own files, never from the review job. */
export async function readRun(
  env: Record<string, string | undefined>,
  fs: Pick<Fs, "readFile">,
): Promise<Run> {
  const read = (name: string) => {
    const value = env[name];
    if (!value) throw new PostingError(reviewPostMessages.missing(name));
    return value;
  };
  const repository = read("GITHUB_REPOSITORY");
  const eventName = read("GITHUB_EVENT_NAME");
  const eventPath = read("GITHUB_EVENT_PATH");
  const runId = read("GITHUB_RUN_ID");
  const serverUrl = env["GITHUB_SERVER_URL"] ?? "https://github.com";
  try {
    const payload: unknown = JSON.parse(await fs.readFile(eventPath));
    return {
      repository,
      runId,
      runUrl: `${serverUrl}/${repository}/actions/runs/${runId}`,
      serverUrl,
      task: pickTask({ eventName, payload, repository }),
    };
  } catch (error) {
    const [issue] = error instanceof z.ZodError ? error.issues : [];
    const reason = issue
      ? `${issue.path.join(".")}: ${issue.message}`
      : errorMessage(error);
    throw new PostingError(reviewPostMessages.eventUnreadable(reason), {
      cause: error,
    });
  }
}
