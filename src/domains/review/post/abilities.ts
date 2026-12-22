import type { ReviewAbilities } from "~/core/review/render/finding.js";

/**
 * What the comments may promise. Each turns on in the stage that builds it, so
 * nobody ticks a box or writes a reply that nothing reads.
 */
export const currentAbilities: ReviewAbilities = {
  answersReplies: true,
  fixesBlocking: true,
  fixesSuggestions: true,
};
