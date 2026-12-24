import { reviewSkillPath } from "~/core/review/names.js";

import { neutraliseLine } from "./neutralise.js";

export function ruleFileName(file: string): string {
  return file === reviewSkillPath
    ? "your review skill"
    : neutraliseLine(file, { links: false });
}
