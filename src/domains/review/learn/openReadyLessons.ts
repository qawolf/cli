import { addRule } from "~/core/review/learn/addRule.js";
import type { Lesson } from "~/core/review/learn/lessons.js";
import {
  maxOpenLessons,
  pullRequestsForLesson,
  reviewSkillPath,
} from "~/core/review/names.js";
import { readReviewSkill } from "~/domains/review/pullRequest/readReviewSkill.js";
import type { GitHubAnswer, GitHubClient } from "~/shell/github/types.js";

import {
  type LessonOutcome,
  openLessonPullRequest,
} from "./openLessonPullRequest.js";
import { readSettledLessons } from "./readSettledLessons.js";

type Clients = {
  repository: string;
  reviewGitHub: GitHubClient;
  workflowGitHub: GitHubClient;
};

/** The ones that would have prevented the most defects first, then the most common. */
function byWorth(one: Lesson, other: Lesson): number {
  const defects = ({ taughtBy }: Lesson) =>
    taughtBy.filter(({ source }) => source === "defect-fixed-here").length;
  return (
    defects(other) - defects(one) || other.taughtBy.length - one.taughtBy.length
  );
}

/** Opens a pull request for each lesson that enough pull requests taught and nobody decided on yet. */
export async function openReadyLessons(
  { repository, reviewGitHub, workflowGitHub }: Clients,
  lessons: readonly Lesson[],
): Promise<GitHubAnswer<LessonOutcome[]>> {
  const ready = lessons
    .filter(({ taughtBy }) => taughtBy.length >= pullRequestsForLesson)
    .toSorted(byWorth);
  if (ready.length === 0) return { data: [], type: "ok" };
  const read = await readSettledLessons({
    github: workflowGitHub,
    lessons: ready,
    repository,
  });
  if (read.type === "failed") return read;
  const { defaultBranch, openCount, settled } = read.data;
  const unsettled = ready.filter(({ id }) => !settled.has(id));
  if (unsettled.length === 0) return { data: [], type: "ok" };

  const file = await readReviewSkill({
    commit: defaultBranch.commit,
    github: workflowGitHub,
    repository,
  });
  if (file.type === "failed") return file;
  if (file.data === undefined)
    return {
      message: `There is no review skill to add a rule to. Add one at ${reviewSkillPath}.`,
      status: 0,
      type: "failed",
    };
  const { path, text } = file.data;
  const outcomes: LessonOutcome[] = [];
  let places = maxOpenLessons - openCount;
  for (const lesson of unsettled) {
    const skill = addRule(text, lesson.check);
    if (skill === undefined) continue;
    if (places <= 0) {
      outcomes.push({ check: lesson.check, type: "waiting" });
      continue;
    }
    const outcome = await openLessonPullRequest({
      defaultBranch,
      lesson,
      repository,
      reviewGitHub,
      skill: { content: skill, path },
      workflowGitHub,
    });
    outcomes.push(outcome);
    if (outcome.type !== "failed") places -= 1;
  }
  return { data: outcomes, type: "ok" };
}
