import { createHash } from "node:crypto";

import type { LearnResult } from "~/core/review/result.js";
import type { LessonState, ReviewState } from "~/core/review/state.js";

import { toOneLine } from "./plainText.js";

/** A lesson with every pull request that teaches it. */
export type Lesson = {
  check: string;
  id: string;
  taughtBy: (Pick<LessonState, "evidence" | "source"> & {
    pullRequest: number;
  })[];
};

/** The lessons one pull request holds in its summary comment. */
export type HeldLessons = {
  lessons: readonly LessonState[];
  pullRequest: number;
};

/** The words alone, so other punctuation or capitals don't make another lesson. */
export function wordsOf(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

export function lessonIdOf(check: string): string {
  return createHash("sha256").update(wordsOf(check)).digest("hex").slice(0, 12);
}

/**
 * A pull request counts once for a lesson. A lesson whose id doesn't fit its
 * text was edited by hand, and is left out.
 */
export function tallyLessons(held: readonly HeldLessons[]): Lesson[] {
  const byId = new Map<string, Lesson>();
  for (const { lessons, pullRequest } of held)
    for (const { check: text, evidence, id, source } of lessons) {
      const check = toOneLine(text);
      if (wordsOf(check) === "" || lessonIdOf(check) !== id) continue;
      const lesson = byId.get(id) ?? { check, id, taughtBy: [] };
      byId.set(id, lesson);
      if (lesson.taughtBy.every((other) => other.pullRequest !== pullRequest))
        lesson.taughtBy.push({ evidence, pullRequest, source });
    }
  return [...byId.values()];
}

/** Adds what the agent wrote. A lesson the pull request already holds stays as it is. */
export function addLessons(
  state: ReviewState,
  { lessons }: LearnResult,
  known: readonly Lesson[],
): ReviewState {
  const held = new Map(state.lessons.map((lesson) => [lesson.id, lesson]));
  for (const { check: text, evidence, lessonId, source } of lessons) {
    const check =
      known.find(({ id }) => id === lessonId)?.check ?? toOneLine(text);
    const id = lessonIdOf(check);
    if (wordsOf(check) === "" || held.has(id)) continue;
    held.set(id, { check, evidence: toOneLine(evidence), id, source });
  }
  return { ...state, lessons: [...held.values()] };
}
