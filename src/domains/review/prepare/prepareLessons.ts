import { join } from "node:path";

import { prepareLearn } from "~/domains/review/learn/prepareLearn.js";

import { PrepareFailure } from "./failure.js";
import type { Prepared, PrepareInput } from "./types.js";

export async function prepareLessons({
  folder,
  fs,
  ref,
}: PrepareInput): Promise<Prepared> {
  const resultFile = join(folder, "result.json");
  const learning = await prepareLearn({ folder, ref, resultFile });
  if (learning.type === "failed") throw new PrepareFailure(learning.reason);
  if (learning.type === "nothing") return learning;
  const { files, headSha, prompt } = learning;
  for (const { content, path } of files) await fs.writeFile(path, content);
  return {
    headSha,
    prompt,
    resultFile,
    type: "ready",
    what: "what this pull request teaches",
  };
}
