import { posix } from "node:path";

import { applyEdits } from "~/core/review/fix/applyEdits.js";
import { whyAlwaysSlow } from "~/core/review/lane.js";
import { isGeneratedFile } from "~/core/review/prompt/generatedFile.js";
import type { Edit } from "~/core/review/result.js";
import type { GitHubClient } from "~/shell/github/types.js";

import { type FileToFix, readFileToFix } from "./readFileToFix.js";

export type WantedFix = {
  edits: readonly Edit[];
  id: string;
  /** What the edits do, for the commit. */
  summary: string;
  title: string;
};

export type PreparedFixes = {
  /** The new content of every file that changes. */
  files: { content: string; path: string }[];
  fixes: WantedFix[];
  leftOut: { id: string; reason: string }[];
};

type Input = {
  /** The reviewed commit. The edits count its lines. */
  commit: string;
  github: GitHubClient;
  onlyPeopleChange: readonly string[];
  repository: string;
};
type EditedFile = { content: string; edits: readonly Edit[] };

function whyProtected(
  path: string,
  onlyPeopleChange: readonly string[],
): string | undefined {
  // `.github//workflows/ci.yml` would get past the rules below.
  if (posix.normalize(path) !== path) return `${path} isn't a plain path.`;
  if (whyAlwaysSlow([path], onlyPeopleChange) !== undefined)
    return `Only a person changes ${path}.`;
  if (isGeneratedFile(path)) return `${path} is written by a tool.`;
  return undefined;
}

/**
 * Applies each finding's edits whole or not at all, and leaves out the ones
 * that can't be applied. Where two findings change the same lines, the first
 * one wins.
 */
export async function prepareFixes(
  { commit, github, onlyPeopleChange, repository }: Input,
  wanted: readonly WantedFix[],
): Promise<PreparedFixes> {
  const read = new Map<string, FileToFix>();
  const edited = new Map<string, EditedFile>();

  async function editFile(
    path: string,
    edits: readonly Edit[],
  ): Promise<EditedFile | string> {
    const reason = whyProtected(path, onlyPeopleChange);
    if (reason !== undefined) return reason;
    const file =
      read.get(path) ??
      (await readFileToFix({ commit, github, path, repository }));
    read.set(path, file);
    if (file.type === "not-fixable") return file.reason;
    // Alone first, so a fix that changes nothing can't hide behind another one.
    const alone = applyEdits({ content: file.content, edits });
    if (alone.type === "refused") return `${path}: ${alone.reason}`;
    const all = [...(edited.get(path)?.edits ?? []), ...edits];
    const together = applyEdits({ content: file.content, edits: all });
    return together.type === "refused"
      ? `${path}: ${together.reason}`
      : { content: together.content, edits: all };
  }

  async function applyFix({ edits }: WantedFix): Promise<string | undefined> {
    const files = new Map<string, EditedFile>();
    for (const path of new Set(edits.map(({ file }) => file))) {
      const file = await editFile(
        path,
        edits.filter((edit) => edit.file === path),
      );
      if (typeof file === "string") return file;
      files.set(path, file);
    }
    for (const [path, file] of files) edited.set(path, file);
    return undefined;
  }

  const fixes: WantedFix[] = [];
  const leftOut: PreparedFixes["leftOut"] = [];
  for (const fix of wanted) {
    const reason = await applyFix(fix);
    if (reason === undefined) fixes.push(fix);
    else leftOut.push({ id: fix.id, reason });
  }
  return {
    files: [...edited].map(([path, { content }]) => ({ content, path })),
    fixes,
    leftOut,
  };
}
