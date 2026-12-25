import { z } from "zod";

import { maxPlacesToLook } from "./names.js";
import {
  consideredSchema,
  lineNumber,
  repositoryPath,
  sentence,
} from "./schemaParts.js";

const otherCommentId = z
  .string()
  .regex(/^\d{1,19}(:[0-9a-f]{8})?$/, "must be a comment's id");

/** `jperl`, or `acme/billing` for a team. */
const ownerSchema = z
  .string()
  .regex(
    /^@?[A-Za-z\d-]{1,39}(\/[\w.-]{1,100})?$/,
    "must be a GitHub login or team",
  )
  .transform((owner) => owner.replace(/^@/, ""));

export const editSchema = z
  .object({
    endLine: lineNumber,
    file: repositoryPath,
    replacement: z.string().max(20_000),
    startLine: lineNumber,
  })
  .refine((edit) => edit.endLine >= edit.startLine, {
    message: "endLine must not be before startLine",
  });

const fixSchema = z.discriminatedUnion("kind", [
  z.object({
    edits: z.array(editSchema).min(1).max(20),
    kind: z.literal("edits"),
    summary: sentence,
  }),
  z.object({ kind: z.literal("question"), question: sentence }),
]);

const findingSchema = z
  .object({
    file: repositoryPath,
    fix: fixSchema.optional(),
    level: z.enum(["blocking", "suggestion"]),
    line: lineNumber,
    rule: z
      .object({
        file: repositoryPath,
        line: lineNumber.optional(),
        text: sentence,
      })
      .optional(),
    sameAs: otherCommentId.optional(),
    seenHere: z.string().trim().max(2000).optional(),
    startLine: lineNumber.optional(),
    steps: z.string().trim().max(4000).optional(),
    title: z.string().trim().min(1).max(200),
    why: z.string().trim().min(1).max(2000),
  })
  .refine(
    ({ line, startLine }) => startLine === undefined || startLine <= line,
    {
      message: "startLine must not be after line",
      path: ["startLine"],
    },
  );

const settledSchema = z
  .array(
    z.object({
      how: z.enum(["fixed", "answered", "deferred"]),
      id: z.string().min(1).max(64),
      note: sentence,
    }),
  )
  .max(100);

const stillOpenSchema = z
  .array(
    z.object({
      id: z.string().min(1).max(64),
      lastReply: z.number().int().positive().optional(),
      note: sentence,
    }),
  )
  .max(100);

const evidenceSchema = z
  .array(
    z.object({
      file: repositoryPath.optional(),
      line: lineNumber.optional(),
      needsPerson: z.boolean(),
      rule: sentence,
      why: sentence,
    }),
  )
  .max(20);

export const checkResultSchema = z.object({
  findings: z.array(z.unknown()).max(0).optional(),
  lane: z.undefined("only a look at the new changes has a lane").optional(),
  settled: settledSchema.optional(),
  stillOpen: stillOpenSchema.optional(),
  version: z.literal(1),
});

export const reviewResultSchema = z.object({
  checkedComments: z.array(otherCommentId).max(200).optional(),
  considered: consideredSchema.optional(),
  evidence: evidenceSchema.optional(),
  findings: z.array(findingSchema).max(50),
  lane: z.enum(["fast", "slow"]),
  laneReason: sentence,
  /** Only when the team's skill says where owners are written down. `CODEOWNERS` needs no help. */
  owners: z.array(ownerSchema).max(5).optional(),
  risk: sentence.optional(),
  settled: settledSchema.optional(),
  stillOpen: stillOpenSchema.optional(),
  version: z.literal(1),
  whereToLook: z
    .array(z.object({ file: repositoryPath, line: lineNumber, note: sentence }))
    .max(maxPlacesToLook)
    .optional(),
});

export const learnResultSchema = z.object({
  lessons: z
    .array(
      z.object({
        check: sentence,
        evidence: sentence,
        lessonId: z.string().min(1).max(64).optional(),
        source: z.enum([
          "dismissed-finding",
          "missed-by-review",
          "defect-fixed-here",
        ]),
      }),
    )
    .max(10),
  version: z.literal(1),
});
