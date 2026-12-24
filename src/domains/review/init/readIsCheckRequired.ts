import { z } from "zod";

import {
  type ReviewApp,
  reviewAppIds,
  reviewCheckName,
} from "~/core/review/names.js";

import { parsed } from "./parsed.js";

const rulesSchema = z.array(
  z.object({
    parameters: z
      .object({
        required_status_checks: z
          .array(
            z.object({
              context: z.string(),
              integration_id: z.number().nullish(),
            }),
          )
          .optional(),
      })
      .nullish(),
  }),
);
const protectionSchema = z.object({
  checks: z.array(
    z.object({ app_id: z.number().nullish(), context: z.string() }),
  ),
});

export function readIsCheckRequired({
  app,
  protection,
  rules,
}: {
  app: ReviewApp | undefined;
  protection: string;
  rules: string;
}): boolean {
  const inRules = (parsed(rules, rulesSchema) ?? []).flatMap(
    ({ parameters }) => parameters?.required_status_checks ?? [],
  );
  const inProtection = parsed(protection, protectionSchema)?.checks ?? [];
  return [
    ...inRules.map((check) => ({ ...check, source: check.integration_id })),
    ...inProtection.map((check) => ({ ...check, source: check.app_id })),
  ].some(
    ({ context, source }) =>
      context === reviewCheckName &&
      (app === undefined || source === reviewAppIds[app]),
  );
}
