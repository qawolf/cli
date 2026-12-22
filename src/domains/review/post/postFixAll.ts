import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { shortCommit } from "~/core/review/render/links.js";
import type { ReviewTask } from "~/core/review/task.js";
import type { WantedFix } from "~/domains/review/fix/prepareFixes.js";
import { findSuggestions } from "~/domains/review/pullRequest/findRequest.js";

import { chooseFixes } from "./chooseFixes.js";
import type { AnswerRequest } from "./runAnswer.js";

/** One commit for every suggestion that can be fixed. The box is empty again afterwards. */
export async function postFixAll(
  {
    concludeWith,
    context,
    inputs: { canPush, summary },
    onlyPeopleChange,
    readAnswers,
    review: { findings },
  }: AnswerRequest,
  task: Extract<ReviewTask, { type: "fix-all" }>,
): Promise<string> {
  const asked = findSuggestions({ canPush, summary, task });
  if (asked.type === "nothing") return asked.reason;
  const answers = await readAnswers();
  const wanted = asked.findings.flatMap(({ id, title }): WantedFix[] => {
    const answer = answers.find((one) => one.id === id);
    return answer?.action === "fix"
      ? [{ edits: answer.edits, id, summary: answer.note, title }]
      : [];
  });
  const fix = await chooseFixes(context, onlyPeopleChange, wanted);
  const outcome = await concludeWith({ findings, fix });
  if (outcome.type === "moved")
    return reviewPostMessages.moved(shortCommit(outcome.headSha));
  return fix === undefined
    ? reviewPostMessages.nothingFixed
    : reviewPostMessages.posted(outcome.heading, outcome.url);
}
