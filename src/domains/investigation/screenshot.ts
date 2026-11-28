import { publicContractsV1 } from "@qawolf/api-contracts/v1";
import type { z } from "zod";

import type {
  AuthCommandContext,
  CommandResult,
} from "~/shell/commandContext.js";
import { failureFields } from "~/shell/platform/requestWithRetry.js";

import { downloadTrace } from "./download.js";
import { loadInvestigationParser } from "./lazyParser.js";
import { outputInvestigationInspection } from "./output.js";
import type { InspectOptions, ScreenshotRequest } from "./types.js";

export type AttemptArtifacts = z.infer<
  typeof publicContractsV1.attempt.get.output
>;

async function loadScreenshotArtifacts(
  value: AttemptArtifacts,
): Promise<ScreenshotRequest["artifacts"]> {
  if (value.artifactStatus !== "signed")
    return { trace: { status: value.artifactStatus } };
  const { traceUrl } = value.artifacts;
  return {
    trace: traceUrl
      ? await downloadTrace(traceUrl)
      : { status: "not-captured" },
  };
}

export async function inspectScreenshot(
  ctx: AuthCommandContext,
  options: InspectOptions & { screenshotId: string },
): Promise<CommandResult> {
  const authorized = await ctx.platformClient.callPublicApi(
    publicContractsV1.attempt.get,
    { attemptId: options.attemptId },
  );
  if (!authorized.ok) return failureFields(authorized);
  const parser = await loadInvestigationParser();
  const parsed = await parser.inspectScreenshot({
    artifacts: await loadScreenshotArtifacts(authorized.value),
    attemptId: authorized.value.attempt.attemptId,
    flowId: authorized.value.flowId,
    runId: authorized.value.runId,
    screenshotId: options.screenshotId,
  });
  return outputInvestigationInspection(ctx, options, parsed);
}
