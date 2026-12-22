import type { AutoMerge } from "~/core/review/autoMerge.js";
import { readSkillSetting } from "~/core/review/skillSetting.js";

export type AutoFix = "all" | "fast";

export type SkillRules = {
  alwaysSlow: readonly string[];
  autoFix: AutoFix;
  autoMerge: AutoMerge;
  skillPaths: readonly string[];
};

export function readAutoFix(skill: string): AutoFix | "unknown" {
  const value = readSkillSetting(skill, "auto-fix").toLowerCase();
  if (value === "" || value === "fast") return "fast";
  return value === "all" ? "all" : "unknown";
}
