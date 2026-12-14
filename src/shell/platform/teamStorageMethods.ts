import { flowsMessages } from "~/core/messages/index.js";
import type { Fs } from "~/shell/fs.js";

import type { CallPublicApiMethod } from "./callPublicApi.js";
import type { IdentityResponse } from "./getIdentity.js";
import type { PlatformResult } from "./requestWithRetry.js";
import {
  listTeamStorageFiles,
  requestTeamStorageReadUrl,
} from "./teamStorage.js";
import {
  downloadTeamStorageAssets,
  type SyncTeamStorageAssetsResult,
} from "./teamStorageAssets.js";
import type { TeamStorageFile } from "./types.js";
import type { TeamStorageAssetProgress } from "./writeAssetSnapshot.js";

type Deps = {
  fetch: typeof globalThis.fetch;
  /** Workspace the session chose; a workspace is a team. */
  workspaceId?: string | undefined;
};

type TeamOptions = {
  /** The team whose storage to read, when the caller already knows it. */
  teamId?: string | undefined;
};

export type TeamStorageMethods = {
  listTeamStorageFiles: (
    opts?: TeamOptions,
  ) => Promise<PlatformResult<TeamStorageFile[]>>;
  syncTeamStorageAssets: (
    assetsAbs: string,
    opts?: TeamOptions & {
      onProgress?: (progress: TeamStorageAssetProgress) => void;
    },
  ) => Promise<PlatformResult<SyncTeamStorageAssetsResult>>;
};

/**
 * Reading the team's shared files, and mirroring them into the local assets
 * directory.
 *
 * Both need a team id, which reaches this in one of three ways: the caller
 * names the team (a pull learns it from the environment it pulls), a browser
 * session chose a workspace, or the credential is itself team-scoped.
 */
export function createTeamStorageMethods(
  callPublicApi: CallPublicApiMethod,
  deps: Deps,
  fs: Fs,
  getIdentity: () => Promise<PlatformResult<IdentityResponse>>,
): TeamStorageMethods {
  async function resolveTeamId(
    opts?: TeamOptions,
  ): Promise<PlatformResult<string>> {
    // The environment's own team is the most exact answer: an organization or
    // user key reaches many teams, and the environment being pulled names the
    // one whose storage its flows read.
    if (opts?.teamId !== undefined) return { ok: true, value: opts.teamId };

    // A workspace is a team, so a browser session that chose one already names
    // the team. Preferred over the identity probe because a browser session's
    // identity carries an organization and no team at all — reading it first
    // refused every such session before it reached the API.
    if (deps.workspaceId !== undefined) {
      return { ok: true, value: deps.workspaceId };
    }

    const identity = await getIdentity();
    if (!identity.ok) return identity;
    // No team named and no workspace to fall back on: an organization or user
    // key reaches many teams and names none, so team storage is out of reach.
    if (!("team" in identity.value)) {
      return {
        ok: false,
        error: flowsMessages.pull.teamStorageRequiresTeam,
      };
    }
    return { ok: true, value: identity.value.team.id };
  }

  async function list(
    opts?: TeamOptions,
  ): Promise<PlatformResult<TeamStorageFile[]>> {
    const teamId = await resolveTeamId(opts);
    if (!teamId.ok) return teamId;
    return listTeamStorageFiles(callPublicApi, { teamId: teamId.value });
  }

  return {
    listTeamStorageFiles: list,

    async syncTeamStorageAssets(assetsAbs, opts) {
      const teamId = await resolveTeamId(opts);
      if (!teamId.ok) return teamId;
      const files = await listTeamStorageFiles(callPublicApi, {
        teamId: teamId.value,
      });
      if (!files.ok) return files;
      return downloadTeamStorageAssets(
        { assetsAbs, files: files.value },
        {
          fetch: deps.fetch,
          fs,
          onProgress: opts?.onProgress,
          readUrl: (path) =>
            requestTeamStorageReadUrl(callPublicApi, {
              path,
              teamId: teamId.value,
            }),
        },
      );
    },
  };
}
