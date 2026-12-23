import { join } from "node:path";

import { reviewWorkflowPath } from "~/core/review/names.js";
import type { ReviewAgent } from "~/core/review/setup/agents.js";
import { whenAgentIs } from "~/core/review/setup/agentSteps/types.js";

import type { PrepareDeps } from "./runTask.js";
import type { PrepareInput } from "./types.js";

export async function canSkipAgent({
  agent,
  cwd,
  fs,
}: { agent: ReviewAgent } & Pick<PrepareDeps, "cwd"> &
  Pick<PrepareInput, "fs">): Promise<boolean> {
  if (agent === "custom") return false;
  const path = join(cwd, reviewWorkflowPath);
  return (
    (await fs.pathExists(path)) &&
    (await fs.readFile(path)).includes(whenAgentIs(agent))
  );
}
