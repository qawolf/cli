import { z } from "zod";

import { reviewResultSchema } from "./resultSchema.js";

const findingStateSchema = z.object({
  agreedIn: z.number().int().positive().optional(),
  commentId: z.number().int().positive().optional(),
  file: z.string(),
  id: z.string(),
  leftToPersonIn: z.number().int().positive().optional(),
  level: z.enum(["blocking", "suggestion"]),
  line: z.number().int().positive(),
  /** The author has to decide something before it can be fixed. */
  needsAnswer: z.boolean().optional(),
  startedBy: z.string().optional(),
  status: z.enum(["open", "fixed", "answered", "deferred", "disputed"]),
  title: z.string(),
  /** Kept only when GitHub took no comment on its line, so the summary has to say it. */
  why: z.string().optional(),
});

const lessonStateSchema = z.object({
  check: z.string(),
  evidence: z.string(),
  id: z.string(),
  source: z.enum([
    "dismissed-finding",
    "missed-by-review",
    "defect-fixed-here",
  ]),
});

const reviewStateSchema = z.object({
  autoMergeBy: z.string().optional(),
  checkedComments: z.array(z.string()).optional(),
  findings: z.array(findingStateSchema),
  fixPasses: z.number().int().nonnegative(),
  lane: z.enum(["fast", "slow"]).optional(),
  /** The last commit this review pushed, and the ids of the findings it was for. */
  lastFix: z
    .object({ commit: z.string(), findings: z.array(z.string()) })
    .optional(),
  lastLook: z
    .object({
      commit: z.string(),
      mergeBase: z.string().optional(),
      settledSince: z.array(z.string()),
    })
    .optional(),
  lessons: z.array(lessonStateSchema),
  reviewedBaseBranch: z.string().optional(),
  reviewedCommit: z.string().optional(),
  reviewedMergeBase: z.string().optional(),
  /** What the agent said about `reviewedCommit`. Missing when its last run left no result. */
  verdict: reviewResultSchema
    .pick({
      evidence: true,
      lane: true,
      laneReason: true,
      owners: true,
      risk: true,
      whereToLook: true,
    })
    .optional(),
  version: z.literal(1),
});

export type FindingState = z.infer<typeof findingStateSchema>;
export type LastLook = NonNullable<ReviewState["lastLook"]>;
export type LessonState = z.infer<typeof lessonStateSchema>;
export type Verdict = NonNullable<ReviewState["verdict"]>;
export type ReviewState = z.infer<typeof reviewStateSchema>;

export const emptyReviewState: ReviewState = {
  findings: [],
  fixPasses: 0,
  lessons: [],
  version: 1,
};

const opening = "<!-- qawolf-code-review-state ";
const closing = " -->";

/** `<`, `>` and `-` are escaped, so no text inside can end the HTML comment early. */
export function renderStateBlock(state: ReviewState): string {
  const json = JSON.stringify(state).replace(
    /[<>-]/g,
    (character) =>
      `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
  return `${opening}${json}${closing}`;
}

function findBlock(
  comment: string,
): { end: number; start: number } | undefined {
  const start = comment.lastIndexOf(opening);
  if (start === -1) return undefined;
  const end = comment.indexOf(closing, start);
  return end === -1 ? undefined : { end: end + closing.length, start };
}

/** Changes the block that `readStateBlock` reads, and no other character. */
export function replaceStateBlock(comment: string, state: ReviewState): string {
  const block = findBlock(comment);
  return block === undefined
    ? `${comment}\n\n${renderStateBlock(state)}`
    : `${comment.slice(0, block.start)}${renderStateBlock(state)}${comment.slice(block.end)}`;
}

/** A missing, edited or broken block reads as undefined, and the review starts fresh. */
export function readStateBlock(comment: string): ReviewState | undefined {
  const block = findBlock(comment);
  if (block === undefined) return undefined;
  try {
    const json: unknown = JSON.parse(
      comment.slice(block.start + opening.length, block.end - closing.length),
    );
    const parsed = reviewStateSchema.safeParse(json);
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}
