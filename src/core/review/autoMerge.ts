import type { Lane } from "./result.js";
import { readSkillSetting } from "./skillSetting.js";

export type AutoMerge = "all" | "fast" | "off";

export function readAutoMerge(skill: string): AutoMerge | "unknown" {
  const value = readSkillSetting(skill, "auto-merge").toLowerCase();
  if (value === "") return "fast";
  return value === "all" || value === "fast" || value === "off"
    ? value
    : "unknown";
}

export const mergesLane = (autoMerge: AutoMerge, lane: Lane): boolean =>
  autoMerge === "all" || (autoMerge === "fast" && lane === "fast");

export function runsAfterMerge(workflow: string): boolean {
  const lines = workflow
    .split(/\r?\n/)
    .map((line) => line.replace(/(^|\s)#.*$/, ""));
  const start = lines.findIndex((line) => /^["']?on["']?\s*:/.test(line));
  if (start === -1) return true;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^[^\s-]/.test(line));
  const triggers = [
    lines[start],
    ...rest.slice(0, end === -1 ? undefined : end),
  ];
  return /\b(push|closed)\b/.test(triggers.join("\n"));
}
