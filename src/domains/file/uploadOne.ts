import { publicContractsV1 } from "@qawolf/api-contracts/v1";
import type { z } from "zod";

import { fileMessages } from "~/core/messages/index.js";
import type { AuthCommandContext } from "~/shell/commandContext.js";
import { exitCodes } from "~/shell/exit.js";
import type { WireResult } from "~/shell/platform/createTrpcClient.js";
import { describePutFailure } from "~/shell/platform/describePutFailure.js";

import type { PlannedUpload } from "./collectUploads.js";

export type FileUploadDeps = {
  openFile: (path: string) => Promise<Blob | undefined>;
  putFile: (args: {
    body: Blob;
    headers: Record<string, string>;
    url: string;
  }) => Promise<WireResult<void>>;
};

export type UploadedFile = { filePath: string; size: number };

export type Planned = PlannedUpload & {
  input: z.output<typeof publicContractsV1.file.requestUpload.input>;
};

export type Outcome =
  | { ok: true; file: UploadedFile }
  | { ok: false; exitCode: number; localPath: string; reason: string };

/** Signs an upload URL for one file and PUTs the file there. */
export async function uploadOne(
  ctx: AuthCommandContext,
  upload: Planned,
  deps: FileUploadDeps,
): Promise<Outcome> {
  const failure = (reason: string, exitCode: number): Outcome => ({
    exitCode,
    localPath: upload.localPath,
    ok: false,
    reason,
  });
  const file = await deps.openFile(upload.localPath);
  if (file === undefined) {
    return failure(
      fileMessages.unreadable(upload.localPath),
      exitCodes.invalidArgs,
    );
  }
  const requested = await ctx.platformClient.callPublicApi(
    publicContractsV1.file.requestUpload,
    upload.input,
  );
  if (!requested.ok) {
    // The platform's own reason, such as a reserved folder, beats the
    // generic HTTP summary.
    return failure(
      requested.errorBody ?? requested.error,
      requested.unreachable === true
        ? exitCodes.network
        : (requested.exitCode ?? exitCodes.testFailure),
    );
  }
  const put = await deps.putFile({
    body: file,
    headers: { "Content-Type": requested.value.contentType },
    url: requested.value.uploadUrl,
  });
  if (!put.ok) return failure(describePutFailure(put.error), exitCodes.network);
  return {
    file: { filePath: requested.value.filePath, size: file.size },
    ok: true,
  };
}
