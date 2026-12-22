import { join, posix } from "node:path";

import { errorCode } from "~/core/errors.js";
import { reviewSkillPath } from "~/core/review/names.js";
import type { ChangedFile } from "~/core/review/changedFile.js";
import type { RuleFiles } from "~/core/review/prompt/types.js";
import type { Fs } from "~/shell/fs.js";

const ruleFileNames = ["AGENTS.md", "CLAUDE.md"];

function foldersAbove(path: string): string[] {
  const parts = path.split("/").slice(0, -1);
  if (path.startsWith("/") || parts.includes("..")) return [];
  return ["", ...parts.map((_, index) => parts.slice(0, index + 1).join("/"))];
}

async function isInCheckout(fs: Fs, path: string): Promise<boolean> {
  try {
    return await fs.pathExists(path);
  } catch (error) {
    const isBelowAFile = errorCode(error) === "ENOTDIR";
    if (isBelowAFile) return false;
    throw error;
  }
}

/** The rules that exist in the checkout and apply to the changed files, outermost first. */
export async function findRuleFiles({
  cwd,
  files,
  fs,
}: {
  cwd: string;
  files: readonly ChangedFile[];
  fs: Fs;
}): Promise<RuleFiles> {
  const folders = new Set(
    files.flatMap(({ path, previousPath }) => [
      ...foldersAbove(path),
      ...(previousPath === undefined ? [] : foldersAbove(previousPath)),
    ]),
  );
  const nearby: string[] = [];
  for (const folder of [...folders].sort())
    for (const name of ruleFileNames) {
      const path = posix.join(folder, name);
      if (await isInCheckout(fs, join(cwd, path))) nearby.push(path);
    }
  const hasSkill = await isInCheckout(fs, join(cwd, reviewSkillPath));
  return { nearby, ...(hasSkill ? { skill: reviewSkillPath } : {}) };
}
