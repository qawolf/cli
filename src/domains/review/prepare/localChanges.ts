import { reviewPrepareMessages } from "~/core/messages/reviewPrepare.js";
import type { ChangedFile } from "~/core/review/changedFile.js";

import { PrepareFailure } from "./failure.js";
import type { Git } from "./git.js";

const statuses: Record<string, string> = {
  A: "added",
  C: "copied",
  D: "removed",
  R: "renamed",
};

/** Reads `git diff --name-status -z`, where a rename is followed by two paths. */
function parseNames(
  text: string,
): Omit<ChangedFile, "additions" | "deletions">[] {
  const fields = text.split("\0");
  const files = [];
  for (let index = 0; index + 1 < fields.length; ) {
    const letter = fields[index]?.[0] ?? "";
    const hasTwoPaths = letter === "R" || letter === "C";
    const first = fields[index + 1] ?? "";
    files.push({
      path: hasTwoPaths ? (fields[index + 2] ?? "") : first,
      status: statuses[letter] ?? "modified",
      ...(hasTwoPaths ? { previousPath: first } : {}),
    });
    index += hasTwoPaths ? 3 : 2;
  }
  return files;
}

/** The changes since this branch left `base`, with the ones not committed yet. */
export async function readLocalChanges(
  git: Git,
  base: string,
): Promise<{ files: ChangedFile[]; startCommit: string }> {
  let startCommit: string;
  try {
    const baseCommit = await git("find the base", [
      "rev-parse",
      "--verify",
      "--end-of-options",
      `${base}^{commit}`,
    ]);
    const start = ["merge-base", baseCommit.trim(), "HEAD"];
    startCommit = (await git("find the base", start)).trim();
  } catch (error) {
    if (!(error instanceof PrepareFailure)) throw error;
    throw new PrepareFailure(reviewPrepareMessages.baseNotFound(base), {
      cause: error,
    });
  }
  const names = parseNames(
    await git("list the changes", [
      "diff",
      "--name-status",
      "--find-renames",
      "-z",
      startCommit,
    ]),
  );
  const files: ChangedFile[] = [];
  for (const file of names) {
    const paths = [file.previousPath, file.path].filter(
      (path) => path !== undefined,
    );
    const text = await git("read the changes", [
      "--literal-pathspecs",
      "diff",
      "--no-color",
      "--no-ext-diff",
      "--no-textconv",
      "--find-renames",
      startCommit,
      "--",
      ...paths,
    ]);
    const start = text.search(/^@@ /m);
    const patch = start === -1 ? undefined : text.slice(start);
    const count = (sign: string) =>
      (patch ?? "").split("\n").filter((line) => line.startsWith(sign)).length;
    files.push({
      ...file,
      additions: count("+"),
      deletions: count("-"),
      ...(patch === undefined ? {} : { patch }),
    });
  }
  return { files, startCommit };
}
