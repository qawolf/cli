import { join } from "node:path";

import { buildKeptPrompt } from "~/core/review/prompt/buildKeptPrompt.js";

const why = "This team wants no review of this pull request.";

export function skipped(folder: string) {
  const resultFile = join(folder, "result.json");
  return {
    prompt: buildKeptPrompt(resultFile, why),
    result: undefined,
    resultFile,
    type: "kept",
  } as const;
}
