import type { AutoMerge } from "~/core/review/autoMerge.js";
import type { Comments } from "~/core/review/comments.js";
import type { Notify } from "~/core/review/notify.js";
import { readSkillSetting } from "~/core/review/skillSetting.js";

export type AutoFix = "all" | "fast" | "off";

export type SkillRules = {
  alwaysSlow: readonly string[];
  autoFix: AutoFix;
  autoMerge: AutoMerge;
  comments: Comments;
  notify: Notify["rules"];
  skillFile?: string | undefined;
  skillPaths: readonly string[];
};

export function readAutoFix(skill: string): AutoFix | "unknown" {
  const value = readSkillSetting(skill, "auto-fix").toLowerCase();
  if (value === "") return "fast";
  return value === "all" || value === "fast" || value === "off"
    ? value
    : "unknown";
}
