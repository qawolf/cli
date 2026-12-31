import type { ReviewAgent } from "~/core/review/setup/agents.js";

export type PromptProfile = "claude" | "openai" | "universal";

export function promptProfileOf({
  agent,
  model,
}: {
  agent?: ReviewAgent | undefined;
  model?: string | undefined;
}): PromptProfile {
  const normalized = (model ?? "").toLowerCase();
  if (
    agent === "claude" ||
    normalized.includes("claude") ||
    normalized.includes("sonnet") ||
    normalized.includes("opus")
  )
    return "claude";
  if (normalized.includes("astra")) return "openai";
  return "universal";
}
