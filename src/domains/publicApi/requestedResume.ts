import { z } from "zod";

import { loopMessages } from "~/core/messages/index.js";
import type { CommandResult } from "~/shell/commandContext.js";

import type { CommandSpec } from "./commandSpecs.js";

const reportedPause = z.object({
  id: z.string(),
  isPaused: z.boolean(),
  pausedReason: z.string().optional(),
});

const reportedLoopOf: Readonly<
  Record<string, z.ZodType<{ loop: z.infer<typeof reportedPause> }>>
> = {
  "loop.update": z.object({ loop: reportedPause }),
  "trigger.update": z
    .object({ trigger: reportedPause })
    .transform(({ trigger }) => ({ loop: trigger })),
};

// The server saves the configuration but leaves a loop paused when no person
// owns its AI, so a requested resume can come back still paused.
export function confirmRequestedResume(
  spec: CommandSpec,
  input: unknown,
  output: unknown,
): CommandResult {
  const reportedLoop = reportedLoopOf[spec.contract.name];
  if (reportedLoop === undefined) return undefined;
  if (!z.object({ isPaused: z.literal(false) }).safeParse(input).success) {
    return undefined;
  }
  const reported = reportedLoop.safeParse(output);
  if (!reported.success || !reported.data.loop.isPaused) return undefined;
  const { loop } = reported.data;
  return loopMessages.stayedPaused({
    command: spec.commandPath.join(" "),
    loopId: loop.id,
    pausedReason: loop.pausedReason,
  });
}
