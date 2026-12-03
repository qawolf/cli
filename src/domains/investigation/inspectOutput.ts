import { basename } from "node:path";

import type { publicContractsV1 } from "@qawolf/api-contracts/v1";
import type { z } from "zod";

import type {
  AuthCommandContext,
  CommandResult,
} from "~/shell/commandContext.js";

type Inspection = z.infer<typeof publicContractsV1.attempt.inspect.output>;

export function renderText(result: Record<string, unknown>): string {
  return JSON.stringify(result, undefined, 2);
}
function exportedFileOf(
  inspection: Inspection,
): { bytes: Buffer; extension: "html" | "jpeg" } | undefined {
  if (inspection.imageJpegBase64 !== undefined)
    return {
      bytes: Buffer.from(inspection.imageJpegBase64, "base64"),
      extension: "jpeg",
    };
  if (inspection.html !== undefined)
    return { bytes: Buffer.from(inspection.html, "utf8"), extension: "html" };
  return undefined;
}
export async function outputInspection({
  ctx,
  inspection,
  outputFile,
}: {
  ctx: Pick<AuthCommandContext, "fs" | "ui">;
  inspection: Inspection;
  outputFile: string | undefined;
}): Promise<CommandResult> {
  if (!outputFile) {
    ctx.ui.output(inspection, inspection.html ?? renderText(inspection));
    return undefined;
  }
  const exported = exportedFileOf(inspection);
  if (!exported)
    return {
      error: "The requested evidence did not contain exportable data.",
      errorBody: renderText(inspection),
    };
  const written = await ctx.fs.writeFileExclusive(outputFile, exported.bytes, {
    mode: 0o600,
  });
  if (!written)
    return {
      error: `Refusing to overwrite existing file: ${outputFile}`,
    };
  const { html: _html, imageJpegBase64: _image, ...described } = inspection;
  ctx.ui.output(
    { ...described, outputFile },
    `${renderText(described)}\nSaved ${exported.extension}: ${basename(outputFile)}`,
  );
  return undefined;
}
