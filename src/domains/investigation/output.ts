import { basename } from "node:path";

import type {
  AuthCommandContext,
  CommandResult,
} from "~/shell/commandContext.js";
import {
  failureFields,
  type PlatformResult,
} from "~/shell/platform/requestWithRetry.js";

import type { InspectOptions, InvestigationResult } from "./types.js";

function renderText(result: Record<string, unknown>): string {
  return JSON.stringify(result, undefined, 2);
}

export function printAnswer(
  ctx: Pick<AuthCommandContext, "ui">,
  answered: PlatformResult<Record<string, unknown>>,
): CommandResult {
  if (!answered.ok) return failureFields(answered);
  ctx.ui.output(answered.value, renderText(answered.value));
  return undefined;
}

export async function outputInvestigationInspection(
  ctx: Pick<AuthCommandContext, "fs" | "ui">,
  options: InspectOptions,
  parsed: InvestigationResult,
): Promise<CommandResult> {
  const { binary, ...result } = parsed;
  if (options.outputFile) {
    if (!binary)
      return {
        error: "The requested evidence did not contain exportable data.",
      };
    const written = await ctx.fs.writeFileExclusive(
      options.outputFile,
      Buffer.from(binary.bytesBase64, "base64"),
      { mode: 0o600 },
    );
    if (!written)
      return {
        error: `Refusing to overwrite existing file: ${options.outputFile}`,
      };
    const output = { ...result, outputFile: options.outputFile };
    ctx.ui.output(
      output,
      `${renderText(result)}\nSaved ${binary.extension}: ${basename(options.outputFile)}`,
    );
    return undefined;
  }
  if (binary?.extension === "html") {
    const html = Buffer.from(binary.bytesBase64, "base64").toString("utf8");
    ctx.ui.output({ ...result, html }, html);
    return undefined;
  }
  ctx.ui.output(result, renderText(result));
  return undefined;
}
