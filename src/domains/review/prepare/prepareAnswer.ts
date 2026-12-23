import { join } from "node:path";

import { buildAnswerPrompt } from "~/core/review/prompt/buildAnswerPrompt.js";
import type { FindingState } from "~/core/review/state.js";
import type { ReviewTask } from "~/core/review/task.js";
import {
  findReply,
  findSuggestions,
  notReviewedYet,
  reviewOf,
} from "~/domains/review/pullRequest/findRequest.js";
import { readWhoCanPush } from "~/domains/review/pullRequest/readPeople.js";
import { readReviewThreads } from "~/domains/review/pullRequest/readReviewThreads.js";
import type { ReviewThread } from "~/domains/review/pullRequest/types.js";

import { dataOf } from "./failure.js";
import { peopleIn, withConversation } from "./openFindings.js";
import type { Prepared, PrepareInput } from "./types.js";
import { readOpenPullRequest, writeCode } from "./writeCode.js";

type AnswerTask = Extract<ReviewTask, { type: "fix-all" | "reply" }>;
type Asked = {
  canPush: ReadonlySet<string>;
  findings: FindingState[];
  threads: ReviewThread[];
  type: "found";
};

/** For a reply, or for the suggestions that someone asked to fix. */
export async function prepareAnswer(
  input: PrepareInput,
  task: AnswerTask,
): Promise<Prepared> {
  const { folder, fs, ref } = input;
  const read = await readOpenPullRequest(ref);
  if (read.type === "nothing") return read;
  const { mergeBase, pullRequest, summary } = read;
  const { baseRef, headSha } = pullRequest;
  const review = reviewOf(summary, { baseRef, headSha, mergeBase });
  if (review === undefined) return notReviewedYet;

  const threads = dataOf(await readReviewThreads(ref), "read the threads");
  const logins = [
    ...peopleIn(threads),
    ...(task.type === "fix-all" ? [task.tickedBy] : []),
  ];
  const canPush = dataOf(
    await readWhoCanPush({ ...ref, logins }),
    "read who can push",
  );
  const find = (): Asked | Extract<Prepared, { type: "nothing" }> => {
    const shared = { canPush, threads };
    if (task.type === "fix-all") {
      const found = findSuggestions({ canPush, summary, task });
      return found.type === "nothing" ? found : { ...shared, ...found };
    }
    const { commentId } = task;
    const { findings } = review;
    const found = findReply({ ...shared, commentId, findings });
    if (found.type === "nothing") return found;
    return found.answered === undefined
      ? { ...shared, findings: [found.finding], type: "found" }
      : { reason: "That reply is already answered.", type: "nothing" };
  };
  const asked = find();
  if (asked.type === "nothing") return asked;

  const { files, rules, subject } = await writeCode(input, pullRequest);
  const findingsFile = join(folder, "findings.json");
  const content = withConversation(asked);
  await fs.writeFile(
    findingsFile,
    `${JSON.stringify(content, undefined, 2)}\n`,
  );
  return {
    headSha,
    mergeBase,
    prompt: buildAnswerPrompt({
      files,
      findingsFile,
      rules,
      subject,
      task: task.type,
    }),
    resultFile: files.result,
    type: "ready",
    what:
      task.type === "reply"
        ? "an answer to a reply"
        : "fixes for the suggestions",
  };
}
