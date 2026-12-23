import { join } from "node:path";

import { reviewPrepareMessages } from "~/core/messages/reviewPrepare.js";
import {
  type AgentSettings,
  readAgentSettings,
} from "~/core/review/agentSettings.js";
import { reviewSkillPath } from "~/core/review/names.js";
import type { Fs } from "~/shell/fs.js";

import { PrepareFailure } from "./failure.js";

export async function chooseAgent({
  checkout,
  fallback,
  fs,
}: {
  checkout: string;
  fallback: Pick<AgentSettings, "agent" | "model">;
  fs: Fs;
}): Promise<AgentSettings> {
  const path = join(checkout, reviewSkillPath);
  const skill = (await fs.pathExists(path)) ? await fs.readFile(path) : "";
  const read = readAgentSettings({ fallback, skill });
  if (read.type === "ok") return read.settings;
  throw new PrepareFailure(
    reviewPrepareMessages.agentSettings[read.problem](read.value),
  );
}
