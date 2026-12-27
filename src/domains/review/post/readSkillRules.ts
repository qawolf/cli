import { posix } from "node:path";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { reviewSkillMessages } from "~/core/messages/reviewSkill.js";
import { readAutoMerge } from "~/core/review/autoMerge.js";
import { chooseComments, readComments } from "~/core/review/comments.js";
import { readAutoFix, type SkillRules } from "~/core/review/fix/autoFix.js";
import { readAlwaysSlow } from "~/core/review/lane.js";
import { readNotify } from "~/core/review/notify.js";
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
      comments: "bugs",
      notify: [],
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
  if (readComments(text) === "unknown") log(reviewPostMessages.commentsUnknown);
  const notify = readNotify(text);
  for (const line of notify.unreadLines)
    log(reviewSkillMessages.notifyUnread(line));
  return {
    alwaysSlow: readAlwaysSlow(text),
    autoFix: autoFix === "unknown" ? "fast" : autoFix,
    autoMerge: autoMerge === "unknown" ? "off" : autoMerge,
    comments: chooseComments(text),
    notify: notify.rules,
    skillFile: path,
    skillPaths,
  };
}
