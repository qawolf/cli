import { z } from "zod";

import type { GitHubAnswer } from "./types.js";

export type RawAnswer = GitHubAnswer<unknown>;

const errorBodySchema = z.object({ message: z.string() });
const refusalSchema = errorBodySchema.extend({
  errors: z.array(z.unknown()).catch([]),
});
const reasonSchema = z.union([
  z.string(),
  errorBodySchema.transform(({ message }) => message),
  z
    .object({
      code: z.string(),
      field: z.string().optional(),
      resource: z.string().optional(),
    })
    .transform(({ code, field, resource }) =>
      [field ?? resource, code].filter(Boolean).join(" is "),
    ),
]);

function describeRefusal({
  errors,
  message,
}: z.infer<typeof refusalSchema>): string {
  const reasons = errors.flatMap((error) => {
    const reason = reasonSchema.safeParse(error);
    return reason.success ? [reason.data] : [];
  });
  return reasons.length === 0 ? message : `${message}: ${reasons.join("; ")}`;
}

export async function readAnswer(response: Response): Promise<RawAnswer> {
  const text = await response.text();
  let body: unknown;
  try {
    body = text === "" ? undefined : JSON.parse(text);
  } catch {
    body = undefined;
  }
  if (response.ok) return { data: body, type: "ok" };
  const parsed = refusalSchema.safeParse(body);
  return {
    message: parsed.success
      ? describeRefusal(parsed.data)
      : response.statusText,
    status: response.status,
    type: "failed",
  };
}

export function parseAnswer<Data>(
  schema: z.ZodType<Data>,
  answer: RawAnswer,
): GitHubAnswer<Data> {
  if (answer.type === "failed") return answer;
  const parsed = schema.safeParse(answer.data);
  if (parsed.success) return { data: parsed.data, type: "ok" };
  const [issue] = parsed.error.issues;
  return {
    message: `GitHub answered something unexpected at ${issue?.path.join(".") ?? "the top"}: ${issue?.message ?? ""}`,
    status: 0,
    type: "failed",
  };
}

const graphqlBodySchema = z.object({
  data: z.unknown().optional(),
  errors: z.array(errorBodySchema).optional(),
});

/** GraphQL answers 200 for a refused mutation, with the reason in `errors`. */
export function unwrapGraphql(answer: RawAnswer): RawAnswer {
  if (answer.type === "failed") return answer;
  const body = graphqlBodySchema.safeParse(answer.data);
  if (!body.success)
    return {
      message: "GitHub answered no GraphQL body.",
      status: 0,
      type: "failed",
    };
  const [error] = body.data.errors ?? [];
  return error
    ? { message: error.message, status: 200, type: "failed" }
    : { data: body.data.data, type: "ok" };
}
