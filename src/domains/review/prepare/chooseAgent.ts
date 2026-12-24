import { join } from "node:path";

import { reviewPrepareMessages } from "~/core/messages/reviewPrepare.js";
import {
  type AgentSettings,
  readAgentSettings,
} from "~/core/review/agentSettings.js";
import { reviewSkillPath } from "~/core/review/names.js";
import type { Fs } from "~/shell/fs.js";

import { PrepareFailure } from "./failure.js";

export async function readSkill(fs: Fs, checkout: string): Promise<string> {
  const path = join(checkout, reviewSkillPath);
  return (await fs.pathExists(path)) ? fs.readFile(path) : "";
}

export function chooseAgent({
  fallback,
  skill,
}: {
  fallback: Pick<AgentSettings, "agent" | "model">;
  skill: string;
}): AgentSettings {
  const read = readAgentSettings({ fallback, skill });
  if (read.type === "ok") return read.settings;
  throw new PrepareFailure(
    reviewPrepareMessages.agentSettings[read.problem](read.value),
  );
}
