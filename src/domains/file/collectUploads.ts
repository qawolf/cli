import { basename, join, resolve } from "node:path";

import { fileMessages } from "~/core/messages/index.js";
import type { Fs } from "~/shell/fs.js";

export type PlannedUpload = {
  /** Where the file goes in team storage. */
  filePath: string;
  localPath: string;
};

type Collected =
  | { ok: true; value: PlannedUpload[] }
  | { ok: false; error: string };

const storagePath = (...segments: (string | undefined)[]) =>
  segments
    .filter((segment) => segment !== undefined && segment !== "")
    .join("/");

/**
 * Lists the files to upload and where each goes. A file goes into the folder
 * under its own name. A folder keeps its own name, as when a person picks a
 * folder on the Storage page, and its files keep their paths under it.
 * Symbolic links inside a folder are skipped, so a walk never leaves the tree.
 */
export async function collectUploads(
  fs: Pick<Fs, "readdirWithTypes" | "stat">,
  paths: readonly string[],
  folder: string | undefined,
): Promise<Collected> {
  const uploads: PlannedUpload[] = [];
  for (const path of paths) {
    const stats = await fs.stat(path).catch(() => undefined);
    const name = basename(resolve(path));
    if (stats?.isFile() === true) {
      uploads.push({ filePath: storagePath(folder, name), localPath: path });
    } else if (stats?.isDirectory() === true) {
      const found = await walk(fs, path, storagePath(folder, name));
      if (found.length === 0)
        return { ok: false, error: fileMessages.noFiles(path) };
      uploads.push(...found);
    } else {
      return { ok: false, error: fileMessages.missing(path) };
    }
  }

  const seen = new Map<string, string>();
  for (const upload of uploads) {
    const first = seen.get(upload.filePath);
    if (first !== undefined) {
      return {
        ok: false,
        error: fileMessages.duplicateTarget(
          upload.filePath,
          first,
          upload.localPath,
        ),
      };
    }
    seen.set(upload.filePath, upload.localPath);
  }
  return { ok: true, value: uploads };
}

async function walk(
  fs: Pick<Fs, "readdirWithTypes">,
  localDir: string,
  storageDir: string,
): Promise<PlannedUpload[]> {
  const entries = await fs.readdirWithTypes(localDir);
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const uploads: PlannedUpload[] = [];
  for (const entry of entries) {
    const localPath = join(localDir, entry.name);
    const filePath = storagePath(storageDir, entry.name);
    if (entry.isDirectory()) {
      uploads.push(...(await walk(fs, localPath, filePath)));
    } else if (entry.isFile()) {
      uploads.push({ filePath, localPath });
    }
  }
  return uploads;
}
