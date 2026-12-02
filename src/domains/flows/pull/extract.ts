import { makeDefaultFs } from "~/shell/fs.js";
import type { Fs } from "~/shell/fs.js";
import { dirname, resolve } from "node:path";
import { entries, type ReadEntry } from "tar";

import { flowsMessages } from "~/core/messages/index.js";
import { checkEntrySize } from "./entrySize.js";
import { validateEntryPath } from "./entryPath.js";

const defaultMaxEntryBytes = 50 * 1024 * 1024;
const defaultMaxTotalBytes = 500 * 1024 * 1024;

type ExtractOptions = {
  readonly maxEntryBytes?: number;
  readonly maxTotalBytes?: number;
};

/**
 * Extract a gzipped tar archive into `destDir`.
 *
 * Precondition: `destDir` must be a freshly created empty directory.
 * Pre-existing symlinks beneath `destDir` would let archive entries escape
 * the destination via symlink traversal; callers must guarantee no such
 * symlinks exist before invoking (e.g. by using a freshly-minted temp dir).
 */
export async function extractTarGz(
  tgzPath: string,
  destDir: string,
  opts: ExtractOptions = {},
  fs: Fs = makeDefaultFs(),
): Promise<void> {
  const maxEntryBytes = opts.maxEntryBytes ?? defaultMaxEntryBytes;
  const maxTotalBytes = opts.maxTotalBytes ?? defaultMaxTotalBytes;
  await fs.mkdir(destDir, { recursive: true });
  const destResolved = resolve(destDir);

  let total = 0;
  // `entries` gunzips the input and reads it only as each entry is consumed.
  // Leaving the loop early (a guard throws) releases the read stream.
  for await (const entry of entries(fs.createReadStream(tgzPath), {
    strict: true,
  })) {
    total += await handleEntry({
      entry,
      destResolved,
      maxEntryBytes,
      maxTotalBytes,
      total,
      fs,
    });
  }
}

type HandleArgs = {
  entry: ReadEntry;
  destResolved: string;
  maxEntryBytes: number;
  maxTotalBytes: number;
  // Bytes accepted so far across previous entries in the archive.
  total: number;
  fs: Fs;
};

// Returns the number of bytes written for the entry.
async function handleEntry(args: HandleArgs): Promise<number> {
  const { entry, destResolved, maxEntryBytes, maxTotalBytes } = args;
  const target = validateEntryPath(entry.path, destResolved);

  if (entry.type === "SymbolicLink" || entry.type === "Link") {
    throw new Error(flowsMessages.pull.symlinkRejected(entry.path));
  }
  if (entry.type === "Directory") {
    await args.fs.mkdir(target, { recursive: true });
    return 0;
  }

  const size = checkEntrySize({
    entry,
    maxEntryBytes,
    maxTotalBytes,
    total: args.total,
  });

  await args.fs.mkdir(dirname(target), { recursive: true });

  // Buffer entry data into memory, then write the file. Atomicity for the
  // bundle as a whole comes from stageBundle's rename-into-place swap, not
  // from this per-entry write. Flow files are small (KB) so the memory cost
  // is bounded by maxEntryBytes.
  await args.fs.writeFile(target, Buffer.from(await entry.bytes()));
  // Preserve the tar entry's mtime so the manifest's `qawolfCommittedAt`
  // (sampled from any flow file's mtime in buildManifest) reflects the
  // source commit time rather than the extraction time.
  if (entry.mtime) await args.fs.utimes(target, entry.mtime, entry.mtime);
  return size;
}
