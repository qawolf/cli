import { z } from "zod";

import { editSchema } from "./resultSchema.js";
import { sentence } from "./schemaParts.js";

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
        z.object({
          action: z.literal("none"),
          edits: z.undefined("only a fix has edits").optional(),
          id: findingId,
          note: sentence.optional(),
        }),
      ]),
    )
    .max(50),
  version: z.literal(1),
});
