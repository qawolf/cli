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

// Each read URL is signed just before its download, so a URL never expires
// while it waits behind slower files.
const concurrency = 4;

export async function writeAssetSnapshot(
  args: WriteAssetSnapshotArgs,
): Promise<number> {
  const { deps } = args;
  await deps.fs.mkdir(args.tmpAssets, { recursive: true });
  const downloads: ReusableAssetFile[] = [];
  for (const asset of args.safeFiles) {
    if (!args.reusable.has(asset.relativePath)) {
      downloads.push(asset);
      continue;
    }
    const dest = join(args.tmpAssets, asset.relativePath);
    await deps.fs.mkdir(dirname(dest), { recursive: true });
    await deps.fs.copyFile(join(args.assetsAbs, asset.relativePath), dest);
  }

  let downloadedCount = 0;
  let next = 0;
  let failure: Error | undefined;
  const download = async ({ file, relativePath }: ReusableAssetFile) => {
    const dest = join(args.tmpAssets, relativePath);
    await deps.fs.mkdir(dirname(dest), { recursive: true });
    const url = await deps.readUrl(file.path);
    if (!url.ok) {
      throw new Error(describeTeamStorageReadUrlError(file.path, url.error));
    }
    const result = await fetchSignedUrl(
      { url: url.value, dest },
      { fetch: deps.fetch, fs: deps.fs },
    );
    if (!result.ok) {
      throw new Error(
        describeTeamStorageDownloadError(file.path, result.error),
      );
    }
  };
  // After a failure no new download starts; the ones in flight finish.
  const worker = async () => {
    while (failure === undefined && next < downloads.length) {
      const asset = downloads[next++]!;
      deps.onProgress?.({ current: next, total: downloads.length });
      try {
        await download(asset);
        downloadedCount++;
      } catch (error) {
        failure ??= error instanceof Error ? error : new Error(String(error));
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  if (failure !== undefined) throw failure;
  return downloadedCount;
}
