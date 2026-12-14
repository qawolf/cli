import { join } from "node:path";

import type { Fs } from "~/shell/fs.js";
import type { AssetManifestEntry } from "./teamStorageAssetManifest.js";
import type { TeamStorageFile } from "./types.js";

export type ReusableAssetFile = {
  file: TeamStorageFile;
  relativePath: string;
};

export async function reusableAssetPaths(
  assetsAbs: string,
  safeFiles: readonly ReusableAssetFile[],
  manifest: Map<string, AssetManifestEntry>,
  fs: Fs,
): Promise<Set<string>> {
  const reusable = new Set<string>();
  for (const { file, relativePath } of safeFiles) {
    if (await canReuseAsset(assetsAbs, relativePath, file, manifest, fs)) {
      reusable.add(relativePath);
    }
  }
  return reusable;
}

async function canReuseAsset(
  assetsAbs: string,
  relativePath: string,
  file: TeamStorageFile,
  manifest: Map<string, AssetManifestEntry>,
  fs: Fs,
): Promise<boolean> {
  // Storage sets a new upload time on every write, so the same size and upload
  // time mean the same file. Manifests from before file.list carry them too.
  const previous = manifest.get(relativePath);
  if (previous?.updatedAt === undefined) return false;
  if (
    previous.size !== file.size ||
    Date.parse(previous.updatedAt) !== Date.parse(file.updatedAt)
  ) {
    return false;
  }
  return fs.pathExists(join(assetsAbs, relativePath));
}
