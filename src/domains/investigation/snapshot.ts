import { publicContractsV1 } from "@qawolf/api-contracts/v1";

import type {
  AuthCommandContext,
  CommandResult,
} from "~/shell/commandContext.js";
import { failureFields } from "~/shell/platform/requestWithRetry.js";

import { outputInvestigationInspection } from "./output.js";
import type { InspectOptions } from "./types.js";

function snapshotDocument(html: string): string {
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; form-action 'none'; frame-src 'none'; img-src data:">${html}`;
}

export async function inspectSnapshot(
  ctx: AuthCommandContext,
  options: InspectOptions & { snapshotId: string },
): Promise<CommandResult> {
  const answered = await ctx.platformClient.callPublicApi(
    publicContractsV1.attempt.getSnapshot,
    {
      attemptId: options.attemptId,
      format: options.format,
      snapshotId: options.snapshotId,
    },
  );
  if (!answered.ok) return failureFields(answered);
  if (!("html" in answered.value) || answered.value.html === undefined)
    return outputInvestigationInspection(ctx, options, answered.value);
  const { html, ...metadata } = answered.value;
  return outputInvestigationInspection(ctx, options, {
    ...metadata,
    binary: {
      bytesBase64: Buffer.from(snapshotDocument(html)).toString("base64"),
      extension: "html",
    },
  });
}
