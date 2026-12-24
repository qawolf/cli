import { readSkillSetting } from "./skillSetting.js";

export type Comments = "all" | "blocking" | "bugs";

export function readComments(skill: string): Comments | "unknown" {
  const value = readSkillSetting(skill, "comments").toLowerCase();
  if (value === "") return "bugs";
  return value === "all" || value === "blocking" || value === "bugs"
    ? value
    : "unknown";
}

export function chooseComments(skill: string): Comments {
  const comments = readComments(skill);
  return comments === "unknown" ? "bugs" : comments;
}
