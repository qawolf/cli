import { join } from "node:path";

import { maxDiffLength } from "~/core/review/prompt/dataFiles.js";

import { compareSince, type Since } from "./compareSince.js";
import type { PrepareInput } from "./types.js";

export type ChangeSince = {
  hasNews: boolean;
  isSmall: boolean;
  path: string;
};

const maxLinesOfSmallPush = 50;

const nothingChanged =
  "Nothing changed in this pull request. The new commits only bring in its base branch, which can settle a finding that is still open.\n";

export async function hasNewsSince(
  input: PrepareInput,
  since: Since,
): Promise<boolean> {
  const compared = await compareSince(input, since);
  return compared === undefined || compared.diff + compared.bothChanged !== "";
}

/** Undefined when the whole pull request has to be read again. */
export async function writeChangeSince(
  input: PrepareInput,
  since: Since,
): Promise<ChangeSince | undefined> {
  const compared = await compareSince(input, since);
  if (compared === undefined) return undefined;
  const { bothChanged, changedLines, diff } = compared;
  const patch = `${diff === "" ? nothingChanged : diff}${bothChanged}`;
  if (patch.length > maxDiffLength) return undefined;
  const path = join(input.folder, "changes-since-last-review.patch");
  await input.fs.writeFile(path, patch);
  return {
    hasNews: diff + bothChanged !== "",
    isSmall: bothChanged === "" && changedLines <= maxLinesOfSmallPush,
    path,
  };
}
