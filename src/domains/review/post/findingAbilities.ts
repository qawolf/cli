import type { ReviewAbilities } from "~/core/review/render/finding.js";

import type { FindingFixes } from "./chooseFixes.js";
import type { NewFinding } from "./chooseThreads.js";
import type { PostContext } from "./types.js";

export function abilitiesFor(
  { finding, id }: NewFinding,
  { abilities }: PostContext,
  fixes: FindingFixes,
): ReviewAbilities {
  return {
    ...abilities,
    answersReplies: abilities.answersReplies && fixes.onRequest(finding.level),
    fixesBlocking: abilities.fixesBlocking && fixes.now.has(id),
  };
}
