import { publicContractsV1 } from "@qawolf/api-contracts/v1";

import type { CallPublicApiMethod } from "./callPublicApi.js";
import type { PlatformResult } from "./requestWithRetry.js";
import type { TeamStorageFile } from "./types.js";

const pageSize = 1000;

/**
 * Lists every file in a team's storage with `file.list`, page by page. The
 * platform leaves out the folders QA Wolf keeps for its own data.
 */
export async function listTeamStorageFiles(
  callPublicApi: CallPublicApiMethod,
  args: { teamId: string },
): Promise<PlatformResult<TeamStorageFile[]>> {
  const files: TeamStorageFile[] = [];
  let cursor: string | undefined;
  do {
    const result = await callPublicApi(publicContractsV1.file.list, {
      limit: pageSize,
      workspaceId: args.teamId,
      ...(cursor === undefined ? {} : { cursor }),
    });
    if (!result.ok) return result;
    for (const file of result.value.files) {
      files.push({
        path: file.filePath,
        size: file.size,
        updatedAt: file.updatedAt,
      });
    }
    cursor = result.value.nextCursor;
  } while (cursor !== undefined);

  return { ok: true, value: files };
}

/** Signs a short-lived read URL for one file with `file.requestDownload`. */
export async function requestTeamStorageReadUrl(
  callPublicApi: CallPublicApiMethod,
  args: { path: string; teamId: string },
): Promise<PlatformResult<string>> {
  const result = await callPublicApi(publicContractsV1.file.requestDownload, {
    filePath: args.path,
    workspaceId: args.teamId,
  });
  if (!result.ok) return result;
  return { ok: true, value: result.value.readUrl };
}
