import { dirname, join } from "node:path";

import type { Fs } from "~/shell/fs.js";
import {
  describeTeamStorageDownloadError,
  describeTeamStorageReadUrlError,
} from "./describeErrors.js";
import { fetchSignedUrl } from "./fetchSignedUrl.js";
import type { PlatformResult } from "./requestWithRetry.js";
import type { ReusableAssetFile } from "./teamStorageAssetReuse.js";

/**
 * Per-file download progress: `current` is the file being downloaded, `total`
 * counts only files that actually download (reused and skipped files are
 * excluded).
 */
export type TeamStorageAssetProgress = {
  current: number;
  total: number;
};

/** Signs a read URL for one file, just before it downloads. */
export type ReadUrl = (path: string) => Promise<PlatformResult<string>>;

type WriteAssetSnapshotArgs = {
  assetsAbs: string;
  deps: {
    fetch: typeof globalThis.fetch;
    fs: Fs;
    onProgress?: ((progress: TeamStorageAssetProgress) => void) | undefined;
    readUrl: ReadUrl;
  };
  reusable: ReadonlySet<string>;
  safeFiles: readonly ReusableAssetFile[];
  tmpAssets: string;
};

export async function writeAssetSnapshot(
  args: WriteAssetSnapshotArgs,
): Promise<number> {
  let downloadedCount = 0;
  const total = args.safeFiles.filter(
    ({ relativePath }) => !args.reusable.has(relativePath),
  ).length;
  await args.deps.fs.mkdir(args.tmpAssets, { recursive: true });

  for (const { file, relativePath } of args.safeFiles) {
    const dest = join(args.tmpAssets, relativePath);
    await args.deps.fs.mkdir(dirname(dest), { recursive: true });
    if (args.reusable.has(relativePath)) {
      await args.deps.fs.copyFile(join(args.assetsAbs, relativePath), dest);
      continue;
    }

    args.deps.onProgress?.({ current: downloadedCount + 1, total });
    const url = await args.deps.readUrl(file.path);
    if (!url.ok) {
      throw new Error(describeTeamStorageReadUrlError(file.path, url.error));
    }
    const result = await fetchSignedUrl(
      { url: url.value, dest },
      { fetch: args.deps.fetch, fs: args.deps.fs },
    );
    if (!result.ok) {
      throw new Error(
        describeTeamStorageDownloadError(file.path, result.error),
      );
    }
    downloadedCount++;
  }

  return downloadedCount;
}
