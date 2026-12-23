import { posix } from "node:path";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { readAutoMerge } from "~/core/review/autoMerge.js";
import { readAutoFix, type SkillRules } from "~/core/review/fix/autoFix.js";
import { readAlwaysSlow } from "~/core/review/lane.js";
import { readReviewSkill } from "~/domains/review/pullRequest/readReviewSkill.js";

import { required } from "./required.js";
import type { PostContext } from "./types.js";

/** From the default branch, so a pull request can't take itself off the list. */
export async function readSkillRules({
  clients,
  links: { repository },
  log,
}: PostContext): Promise<SkillRules> {
  const skill = required(
    await readReviewSkill({
      github: clients.workflow ?? clients.posting,
      repository,
    }),
    "show the review skill",
  );
  if (skill === undefined)
    return {
      alwaysSlow: [],
      autoFix: "fast",
      autoMerge: "fast",
      skillPaths: [],
    };
  const { path, text } = skill;
  const folder = posix.dirname(path);
  // Behind a link, the skill is not where the lane rules expect it.
  const real =
    skill.links.length === 0
      ? []
      : [...skill.links, folder === "." ? path : `${folder}/`];
  const skillPaths = real.map((one) => `/${one}`);
  const autoFix = readAutoFix(text);
  if (autoFix === "unknown") log(reviewPostMessages.autoFixUnknown);
  const autoMerge = readAutoMerge(text);
  if (autoMerge === "unknown") log(reviewPostMessages.autoMergeUnknown);
  return {
    alwaysSlow: [...skillPaths, ...readAlwaysSlow(text)],
    autoFix: autoFix === "all" ? "all" : "fast",
    autoMerge: autoMerge === "unknown" ? "off" : autoMerge,
    skillPaths,
  };
}
