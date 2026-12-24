import type { z } from "zod";

export function parsed<Value>(
  text: string,
  schema: z.ZodType<Value>,
): Value | undefined {
  try {
    return schema.parse(JSON.parse(text));
  } catch {
    return undefined;
  }
}
