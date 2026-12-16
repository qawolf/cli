import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, normalize } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { createPlatformClient } from "./createPlatformClient.js";
import {
  makeTeamStorageFetch,
  type StoredFile,
} from "./teamStorage.testUtils.js";

let workDir = "";
let assetsDir = "";

beforeEach(async () => {
  workDir = await mkdtemp(join(tmpdir(), "qawolf-platform-assets-reuse-"));
  assetsDir = join(workDir, "assets");
  await mkdir(assetsDir, { recursive: true });
});

afterEach(async () => {
  await rm(workDir, { recursive: true, force: true });
});

describe("PlatformClient.syncTeamStorageAssets reuse", () => {
  it("keeps assets in place, unsigned, when size and upload time are unchanged", async () => {
    const files = teamStorageFiles();
    const firstFetch = makeFetch(files);
    await createPlatformClient("qawolf_key", {
      baseUrl: "https://test.qawolf.com",
      fetch: firstFetch.fetch,
    }).syncTeamStorageAssets(assetsDir);
    const rootStat = await stat(join(assetsDir, "root.txt"));
    const secondFetch = makeFetch(files, { failAssetFetches: true });

    const result = await createPlatformClient("qawolf_key", {
      baseUrl: "https://test.qawolf.com",
      fetch: secondFetch.fetch,
    }).syncTeamStorageAssets(assetsDir);

    expect(result).toEqual({
      ok: true,
      value: { downloadedCount: 0, reusedCount: 2, skippedCount: 0 },
    });
    expect(secondFetch.signedPaths).toEqual([]);
    expect(secondFetch.assetUrls).toEqual([]);
    expect((await stat(join(assetsDir, "root.txt"))).mtimeMs).toBe(
      rootStat.mtimeMs,
    );
  });

  it("reuses assets that a CLI before file.list pulled", async () => {
    const files = teamStorageFiles();
    await writeFile(join(assetsDir, "root.txt"), "root");
    await mkdir(join(assetsDir, "nested"), { recursive: true });
    await writeFile(join(assetsDir, "nested", "data.csv"), "nested");
    // Earlier versions also wrote each file's etag, which file.list lacks,
    // and keyed it by its local path.
    await writeFile(
      `${assetsDir}.manifest.json`,
      JSON.stringify({
        files: files.map(({ path, size, updatedAt }) => ({
          etag: `${path}-v1`,
          path: normalize(path),
          size,
          updatedAt,
        })),
        version: 1,
      }),
    );
    const fetch = makeFetch(files, { failAssetFetches: true });

    const result = await createPlatformClient("qawolf_key", {
      baseUrl: "https://test.qawolf.com",
      fetch: fetch.fetch,
    }).syncTeamStorageAssets(assetsDir);

    expect(result).toEqual({
      ok: true,
      value: { downloadedCount: 0, reusedCount: 2, skippedCount: 0 },
    });
    expect(fetch.signedPaths).toEqual([]);
  });

  it("fails the sync when a file cannot be signed", async () => {
    const files = teamStorageFiles();
    const fetch = makeTeamStorageFetch(files, {
      body: assetBody,
      unsigned: ["root.txt"],
    });

    const result = await createPlatformClient("qawolf_key", {
      baseUrl: "https://test.qawolf.com",
      fetch: fetch.fetch,
      sleep: async () => {},
    }).syncTeamStorageAssets(assetsDir);

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected a failure");
    expect(result.error).toStartWith(
      "Could not get a download link for the team-storage asset root.txt:",
    );
  });

  it("starts no new download after one fails", async () => {
    const files = ["a", "b", "c", "d", "e", "f"].map((name) => ({
      path: `${name}.txt`,
      readUrl: `https://storage.example.com/${name}`,
      size: 1,
      updatedAt: "2026-01-01T00:00:00.000Z",
    }));
    const fetch = makeTeamStorageFetch(files, {
      body: assetBody,
      unsigned: ["a.txt"],
    });

    const result = await createPlatformClient("qawolf_key", {
      baseUrl: "https://test.qawolf.com",
      fetch: fetch.fetch,
      sleep: async () => {},
    }).syncTeamStorageAssets(assetsDir);

    expect(result.ok).toBe(false);
    // Four download at a time: the three beside a.txt finish, e and f never start.
    expect(fetch.signedPaths.toSorted()).toEqual([
      "a.txt",
      "b.txt",
      "c.txt",
      "d.txt",
    ]);
  });

  it("downloads only files uploaded again while pruning stale paths", async () => {
    const files = teamStorageFiles();
    await createPlatformClient("qawolf_key", {
      baseUrl: "https://test.qawolf.com",
      fetch: makeFetch(files).fetch,
    }).syncTeamStorageAssets(assetsDir);
    await writeFile(join(assetsDir, "stale.txt"), "old");
    const changedFiles = files.map((file) =>
      file.path === "root.txt"
        ? {
            ...file,
            readUrl: "https://storage.example.com/root-v2",
            size: 7,
            updatedAt: "2026-02-01T00:00:00.000Z",
          }
        : file,
    );
    const fetch = makeFetch(changedFiles);
    const progress: { current: number; total: number }[] = [];

    const result = await createPlatformClient("qawolf_key", {
      baseUrl: "https://test.qawolf.com",
      fetch: fetch.fetch,
    }).syncTeamStorageAssets(assetsDir, {
      onProgress: (p) => progress.push(p),
    });

    expect(result).toEqual({
      ok: true,
      value: { downloadedCount: 1, reusedCount: 1, skippedCount: 0 },
    });
    // Progress counts only real downloads; the reused file is not in the total.
    expect(progress).toEqual([{ current: 1, total: 1 }]);
    expect(fetch.signedPaths).toEqual(["root.txt"]);
    expect(fetch.assetUrls).toEqual(["https://storage.example.com/root-v2"]);
    expect(await readFile(join(assetsDir, "root.txt"), "utf8")).toBe("root-v2");
    expect(await readFile(join(assetsDir, "nested", "data.csv"), "utf8")).toBe(
      "nested",
    );
    expect(await exists(join(assetsDir, "stale.txt"))).toBe(false);
  });
});

function teamStorageFiles(): StoredFile[] {
  return [
    {
      path: "root.txt",
      readUrl: "https://storage.example.com/root",
      size: 4,
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      path: "nested/data.csv",
      readUrl: "https://storage.example.com/nested",
      size: 6,
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ];
}

function makeFetch(
  files: StoredFile[],
  opts: { failAssetFetches?: boolean } = {},
) {
  return makeTeamStorageFetch(files, { ...opts, body: assetBody });
}

function assetBody(url: string): string {
  if (url.endsWith("/root")) return "root";
  if (url.endsWith("/root-v2")) return "root-v2";
  if (url.endsWith("/nested")) return "nested";
  return "unexpected";
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}
