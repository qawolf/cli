import { publicContractsV1 } from "@qawolf/api-contracts/v1";

import type {
  AuthCommandContext,
  CommandResult,
} from "~/shell/commandContext.js";

import { parseInspectFlags } from "./inspectFlags.js";
import { inspectFromPlatform } from "./inspectViews.js";
import { printAnswer } from "./output.js";
import type { InspectOptions } from "./types.js";

export type { InspectOptions } from "./types.js";

export async function handleInvestigationSummary(
  ctx: AuthCommandContext,
  attemptId: string,
): Promise<CommandResult> {
  return printAnswer(
    ctx,
    await ctx.platformClient.callPublicApi(
      publicContractsV1.attempt.investigate,
      { attemptId },
    ),
  );
}

export async function handleInvestigationInspect(
  ctx: AuthCommandContext,
  options: InspectOptions,
): Promise<CommandResult> {
  const filters = parseInspectFlags(options);
  if (filters === undefined || "error" in filters) return filters;
  if (options.outputFile && (await ctx.fs.pathExists(options.outputFile)))
    return {
      error: `Refusing to overwrite existing file: ${options.outputFile}`,
    };
  return inspectFromPlatform(ctx, options, filters);
}
