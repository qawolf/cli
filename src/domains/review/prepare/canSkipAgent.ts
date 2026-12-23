import { join } from "node:path";

import { reviewWorkflowPath } from "~/core/review/names.js";
import { startsOnlyChosenAgent } from "~/core/review/setup/agentSteps/types.js";

import type { PrepareDeps } from "./runTask.js";
import type { PrepareInput } from "./types.js";

export async function canSkipAgent({
  cwd,
  fs,
}: Pick<PrepareDeps, "cwd"> & Pick<PrepareInput, "fs">): Promise<boolean> {
  const path = join(cwd, reviewWorkflowPath);
  return (
    (await fs.pathExists(path)) &&
    startsOnlyChosenAgent(await fs.readFile(path))
  );
}
