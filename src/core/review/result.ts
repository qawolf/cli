import type { z } from "zod";

import { answerResultSchema } from "./answerResultSchema.js";
import {
  checkResultSchema,
  type editSchema,
  learnResultSchema,
  reviewResultSchema,
} from "./resultSchema.js";

export type ReviewResult = z.infer<typeof reviewResultSchema>;
export type Edit = z.infer<typeof editSchema>;
export type Finding = ReviewResult["findings"][number];
export type Lane = ReviewResult["lane"];
export type LearnResult = z.infer<typeof learnResultSchema>;

export type CheckResult = z.infer<typeof checkResultSchema>;
export type AnswerResult = z.infer<typeof answerResultSchema>;

export type ParsedResult<Result> =
  /** `leftOut` names the optional parts that had the wrong shape, for the log. */
  | { leftOut: string[]; result: Result; type: "valid" }
  | { reason: string; type: "invalid" };

/** An agent can wrap its JSON in a Markdown fence even when told not to. */
function withoutFence(text: string): string {
  const match = /^\s*```(?:json)?\s*\n([\s\S]*?)\n\s*```\s*$/.exec(text);
  return match?.[1] ?? text;
}

/** What a review can do without. Leaving out `settled` only keeps findings open. */
const optionalPart =
  /^(?:findings\.\d+\.(?:fix|rule|sameAs|seenHere|startLine|steps)|checkedComments|considered(?:\.\d+)?|evidence(?:\.\d+)?|owners|risk|settled|stillOpen|whereToLook)(?=\.|$)/;

const pathOf = ({ path }: z.core.$ZodIssue) => path.join(".");
const describeIssue = (issue: z.core.$ZodIssue) =>
  issue.path.length === 0
    ? issue.message
    : `${pathOf(issue)}: ${issue.message}`;

/** Takes the optional parts that are wrong out of `json`, or nothing when a required one is. */
function leaveOut(
  json: unknown,
  issues: readonly z.core.$ZodIssue[],
): string[] {
  const parts = issues.map((issue) => optionalPart.exec(pathOf(issue))?.[0]);
  if (parts.includes(undefined)) return [];
  for (const part of [...new Set(parts)].toReversed()) {
    const keys = part?.split(".") ?? [];
    const last = keys.pop();
    const holder = keys.reduce<unknown>(
      (value, key) => (value as Record<string, unknown> | undefined)?.[key],
      json,
    );
    if (Array.isArray(holder)) holder.splice(Number(last), 1);
    else if (last !== undefined)
      delete (holder as Record<string, unknown>)[last];
  }
  return issues.map(describeIssue);
}

const maxRepairs = 2;

function parseAndRepair<Result>({
  json,
  leftOut,
  schema,
  triesLeft,
}: {
  json: unknown;
  leftOut: string[];
  schema: z.ZodType<Result>;
  triesLeft: number;
}): ParsedResult<Result> {
  const parsed = schema.safeParse(json);
  if (parsed.success) return { leftOut, result: parsed.data, type: "valid" };
  const { issues } = parsed.error;
  const removed = triesLeft > 0 ? leaveOut(json, issues) : [];
  if (removed.length > 0)
    return parseAndRepair({
      json,
      leftOut: [...leftOut, ...removed],
      schema,
      triesLeft: triesLeft - 1,
    });
  const [issue] = issues;
  return {
    reason: issue ? describeIssue(issue) : "It has the wrong shape.",
    type: "invalid",
  };
}

/**
 * One malformed detail must not cost the team a whole review, so an optional
 * part with the wrong shape is left out. Anything else wrong refuses it all.
 */
function parseResult<Result>(
  text: string,
  schema: z.ZodType<Result>,
): ParsedResult<Result> {
  let json: unknown;
  try {
    json = JSON.parse(withoutFence(text));
  } catch {
    return { reason: "The result file is not JSON.", type: "invalid" };
  }
  return parseAndRepair({ json, leftOut: [], schema, triesLeft: maxRepairs });
}

export function parseReviewResult(text: string): ParsedResult<ReviewResult> {
  return parseResult(text, reviewResultSchema);
}

export function parseCheckResult(text: string): ParsedResult<CheckResult> {
  return parseResult(text, checkResultSchema);
}

export function parseAnswerResult(text: string): ParsedResult<AnswerResult> {
  return parseResult(text, answerResultSchema);
}

export function parseLearnResult(text: string): ParsedResult<LearnResult> {
  return parseResult(text, learnResultSchema);
}
