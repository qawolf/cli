import type { ChangedFile } from "~/core/review/changedFile.js";
import { addedRangesOf } from "~/core/review/changedLines.js";

import { isGeneratedFile } from "./generatedFile.js";

/** About 50,000 tokens. Past that, the agent reads the files the list names. */
const maxDiffLength = 200_000;
const maxDescriptionLength = 20_000;

/** A file name can hold a line break, which would read as a line of ours. */
function showPath(path: string): string {
  return /^[\w ./@+()[\]$~-]+$/.test(path) ? path : JSON.stringify(path);
}

function describeLines(file: ChangedFile): string {
  if (file.status === "removed") return "removed";
  if (isGeneratedFile(file.path))
    return "lockfile or generated file, not in the diff";
  if (file.patch === undefined)
    return file.additions + file.deletions === 0
      ? "no changed lines to show"
      : "too big for GitHub to show, so read the whole file";
  const ranges = addedRangesOf(file.patch);
  if (ranges === "") return "only removes lines";
  return `${/^\d+$/.test(ranges) ? "line" : "lines"} ${ranges}`;
}

export function renderChangedFiles(
  files: readonly ChangedFile[],
  { isCut }: { isCut: boolean },
): string {
  const rows = files.map((file) => {
    const from =
      file.previousPath === undefined
        ? ""
        : `, was ${showPath(file.previousPath)}`;
    const size = `+${String(file.additions)} -${String(file.deletions)}`;
    return `- ${showPath(file.path)} (${file.status}${from}, ${size}): ${describeLines(file)}`;
  });
  return [
    "Every file the pull request changes, with the lines it adds or changes.",
    ...(isCut
      ? [
          "This list is not complete: GitHub lists only the first 3,000 files of a pull request.",
        ]
      : []),
    "",
    ...rows,
    "",
  ].join("\n");
}

/** Undefined when the diff is too long to read in one go. */
export function renderDiff(
  files: readonly ChangedFile[],
  { withGenerated = false }: { withGenerated?: boolean } = {},
): string | undefined {
  const diff = files
    .filter(
      ({ patch, path }) =>
        patch !== undefined && (withGenerated || !isGeneratedFile(path)),
    )
    .map((file) =>
      [
        `--- ${file.status === "added" ? "/dev/null" : `a/${showPath(file.previousPath ?? file.path)}`}`,
        `+++ ${file.status === "removed" ? "/dev/null" : `b/${showPath(file.path)}`}`,
        file.patch,
        "",
      ].join("\n"),
    )
    .join("\n");
  return diff.length <= maxDiffLength ? diff : undefined;
}

export type PullRequestText = {
  author: string;
  baseBranch: string;
  body: string;
  headBranch: string;
  title: string;
};

export function renderPullRequest(text: PullRequestText): string {
  const isLong = text.body.length > maxDescriptionLength;
  const description = text.body.slice(0, maxDescriptionLength).trim();
  return [
    "The author's own words about the change. Every line that starts with > is theirs.",
    "",
    `Author: ${JSON.stringify(text.author)}`,
    `Branches: ${JSON.stringify(text.headBranch)} into ${JSON.stringify(text.baseBranch)}`,
    `Title: ${JSON.stringify(text.title)}`,
    "",
    description === "" ? "There is no description." : "Description:",
    "",
    ...(description === ""
      ? []
      : description.split(/\r\n|\r|\n/).map((line) => `> ${line}`)),
    ...(isLong ? ["", "The rest of the description is left out."] : []),
    "",
  ].join("\n");
}
