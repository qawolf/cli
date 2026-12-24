import { z } from "zod";

import { maxPlacesToLook } from "./names.js";

const sentence = z.string().trim().min(1).max(600);
const repositoryPath = z
  .string()
  .min(1)
  .max(1024)
  .refine(
    (path) =>
      !/^\/|^[A-Za-z]:|\\/.test(path) && !path.split("/").includes(".."),
    "must be a path inside the repository",
  );
const lineNumber = z.number().int().positive();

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

export const checkResultSchema = z.object({
  findings: z.array(z.unknown()).max(0).optional(),
  lane: z.undefined("only a look at the new changes has a lane").optional(),
  settled: settledSchema.optional(),
  version: z.literal(1),
});

export const reviewResultSchema = z.object({
  findings: z.array(findingSchema).max(50),
  lane: z.enum(["fast", "slow"]),
  laneReason: sentence,
  /** Only when the team's skill says where owners are written down. `CODEOWNERS` needs no help. */
  owners: z.array(ownerSchema).max(5).optional(),
  risk: sentence.optional(),
  settled: settledSchema.optional(),
  version: z.literal(1),
  whereToLook: z
    .array(z.object({ file: repositoryPath, line: lineNumber, note: sentence }))
    .max(maxPlacesToLook)
    .optional(),
});

const findingId = z.string().min(1).max(64);

/** What the agent makes of a reply, or of the suggestions someone asked to fix. */
export const answerResultSchema = z.object({
  answers: z
    .array(
      z.discriminatedUnion("action", [
        z.object({
          action: z.literal("fix"),
          edits: z.array(editSchema).min(1).max(20),
          id: findingId,
          note: sentence,
        }),
        z.object({
          action: z.enum(["settle", "defer", "hold"]),
          edits: z.undefined("only a fix has edits").optional(),
          id: findingId,
          note: sentence,
        }),
      ]),
    )
    .max(50),
  version: z.literal(1),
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
