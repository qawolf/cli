import { posix } from "node:path";

import { runsAfterMerge } from "~/core/review/autoMerge.js";
import { reviewWorkflowPath } from "~/core/review/names.js";

import type { Source } from "./sources.js";

export async function readOtherWorkflows(source: Source) {
  const paths = source.files.filter(
    (path) =>
      /^\.github\/workflows\/[^/]+\.ya?ml$/.test(path) &&
      path !== reviewWorkflowPath,
  );
  return Promise.all(
    paths.map(async (path) => ({
      path,
      text: (await source.read(path)) ?? "",
    })),
  );
}

export const namesOfThoseAfterMerge = (
  workflows: readonly { path: string; text: string }[],
): string[] =>
  workflows
    .filter(({ text }) => runsAfterMerge(text))
    .map(({ path }) => posix.basename(path));
