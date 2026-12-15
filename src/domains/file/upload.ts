import { publicContractsV1 } from "@qawolf/api-contracts/v1";
import { z } from "zod";

import { fileMessages } from "~/core/messages/index.js";
import type {
  AuthCommandContext,
  CommandResult,
} from "~/shell/commandContext.js";
import { exitCodes } from "~/shell/exit.js";

import { collectUploads } from "./collectUploads.js";
import {
  type FileUploadDeps,
  type Outcome,
  type Planned,
  type UploadedFile,
  uploadOne,
} from "./uploadOne.js";

export type { FileUploadDeps } from "./uploadOne.js";

export type FileUploadOptions = {
  folder: string | undefined;
  paths: readonly string[];
  workspaceId: string | undefined;
};

// Each upload URL is signed just before its PUT, so a long run never sends a
// file to a URL that expired while it waited.
const concurrency = 4;

const requestInput = (filePath: string, workspaceId: string | undefined) =>
  publicContractsV1.file.requestUpload.input.safeParse({
    filePath,
    ...(workspaceId === undefined ? {} : { workspaceId }),
  });

/**
 * Uploads local files and folders into team storage, each by
 * file.requestUpload and a PUT. Every path is checked before anything is
 * sent. After a failure no new upload starts, and a rerun replaces the files
 * that made it.
 */
export async function handleFileUpload(
  ctx: AuthCommandContext,
  options: FileUploadOptions,
  deps: FileUploadDeps,
): Promise<CommandResult> {
  const folder = options.folder?.replace(/^\/+|\/+$/g, "");
  const collected = await collectUploads(
    ctx.fs,
    options.paths,
    folder === "" ? undefined : folder,
  );
  if (!collected.ok) {
    return { error: collected.error, exitCode: exitCodes.invalidArgs };
  }
  const planned: Planned[] = [];
  for (const upload of collected.value) {
    const parsed = requestInput(upload.filePath, options.workspaceId);
    if (!parsed.success) {
      return {
        error: fileMessages.invalidTarget(
          upload.localPath,
          upload.filePath,
          z.prettifyError(parsed.error),
        ),
        exitCode: exitCodes.invalidArgs,
      };
    }
    // The blob reads lazily, so opening every file up front only checks it
    // can be read.
    const file = await deps.openFile(upload.localPath);
    if (file === undefined) {
      return {
        error: fileMessages.unreadable(upload.localPath),
        exitCode: exitCodes.invalidArgs,
      };
    }
    planned.push({ ...upload, file, input: parsed.data });
  }

  const uploaded: UploadedFile[] = [];
  let failed: Extract<Outcome, { ok: false }> | undefined;
  let next = 0;
  const worker = async () => {
    while (failed === undefined && next < planned.length) {
      const outcome = await uploadOne(ctx, planned[next++]!, deps);
      if (outcome.ok) {
        uploaded.push(outcome.file);
        ctx.ui.step(
          fileMessages.uploadedFile(outcome.file.filePath, outcome.file.size),
          { current: uploaded.length, total: planned.length },
        );
      } else {
        failed ??= outcome;
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));

  if (failed !== undefined) {
    return {
      error: fileMessages.uploadFailed({
        localPath: failed.localPath,
        reason: failed.reason,
        total: planned.length,
        uploaded: uploaded.length,
      }),
      exitCode: failed.exitCode,
    };
  }
  ctx.ui.output(
    { files: uploaded },
    fileMessages.uploaded(uploaded.length, uploaded[0]?.filePath ?? ""),
  );
  return undefined;
}
