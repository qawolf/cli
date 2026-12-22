import { createHash } from "node:crypto";

/**
 * The same finding gets the same id on a later run, so it is never posted
 * twice. The line is left out: a push above it moves the line, not the problem.
 */
export function findingIdOf({
  file,
  title,
}: {
  file: string;
  title: string;
}): string {
  const text = title
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
  return createHash("sha256")
    .update(`${file}\n${text}`)
    .digest("hex")
    .slice(0, 12);
}
