import { beforeEach, describe, expect, it } from "bun:test";

import { makeMemoryFs } from "~/shell/fs.testUtils.js";
import type { Fs } from "~/shell/fs.js";
import { createPlatformClient } from "./createPlatformClient.js";
import {
  makeTeamStorageFetch,
  type StoredFile,
} from "./teamStorage.testUtils.js";

let fs: Fs;
const assetsDir = "/assets";

beforeEach(async () => {
  fs = makeMemoryFs();
  await fs.mkdir(assetsDir, { recursive: true });
});

describe("PlatformClient.syncTeamStorageAssets", () => {
  it("lists and downloads safe assets through the platform client", async () => {
    const fakeFetch = makeFetch([
      {
        path: "root.txt",
        readUrl: "https://storage.example.com/root",
        size: 4,
      },
      {
        path: "nested/data.csv",
        readUrl: "https://storage.example.com/nested",
        size: 6,
      },
    ]);

    const result = await createPlatformClient("qawolf_key", {
      baseUrl: "https://test.qawolf.com",
      fetch: fakeFetch.fetch,
      fs,
    }).syncTeamStorageAssets(assetsDir);

    expect(result).toEqual({
      ok: true,
      value: { downloadedCount: 2, reusedCount: 0, skippedCount: 0 },
    });
    expect(await fs.readFile("/assets/root.txt")).toBe("root");
    expect(await fs.readFile("/assets/nested/data.csv")).toBe("nested");
  });

  it("reports per-file progress while downloading", async () => {
    const fakeFetch = makeFetch([
      {
        path: "root.txt",
        readUrl: "https://storage.example.com/root",
        size: 4,
      },
      {
        path: "nested/data.csv",
        readUrl: "https://storage.example.com/nested",
        size: 6,
      },
    ]);
    const progress: { current: number; total: number }[] = [];

    await createPlatformClient("qawolf_key", {
      baseUrl: "https://test.qawolf.com",
      fetch: fakeFetch.fetch,
      fs,
    }).syncTeamStorageAssets(assetsDir, {
      onProgress: (p) => progress.push(p),
    });

    expect(progress).toEqual([
      { current: 1, total: 2 },
      { current: 2, total: 2 },
    ]);
  });

  it("writes downloaded assets through the platform fs dependency", async () => {
    const fakeFetch = makeFetch([
      {
        path: "root.txt",
        readUrl: "https://storage.example.com/root",
        size: 4,
      },
    ]);

    const result = await createPlatformClient("qawolf_key", {
      baseUrl: "https://test.qawolf.com",
      fetch: fakeFetch.fetch,
      fs,
    }).syncTeamStorageAssets("/assets");

    expect(result).toEqual({
      ok: true,
      value: { downloadedCount: 1, reusedCount: 0, skippedCount: 0 },
    });
    expect(await fs.readFile("/assets/root.txt")).toBe("root");
  });

  it("replaces stale assets with the current storage snapshot", async () => {
    await fs.writeFile("/assets/stale.txt", "old");
    await fs.mkdir("/assets/stale-dir", { recursive: true });
    await fs.writeFile("/assets/stale-dir/old.txt", "old");
    const fakeFetch = makeFetch([
      {
        path: "root.txt",
        readUrl: "https://storage.example.com/root",
        size: 4,
      },
    ]);

    const result = await createPlatformClient("qawolf_key", {
      baseUrl: "https://test.qawolf.com",
      fetch: fakeFetch.fetch,
      fs,
    }).syncTeamStorageAssets(assetsDir);

    expect(result).toEqual({
      ok: true,
      value: { downloadedCount: 1, reusedCount: 0, skippedCount: 0 },
    });
    expect(await fs.pathExists("/assets/stale.txt")).toBe(false);
    expect(await fs.pathExists("/assets/stale-dir")).toBe(false);
    expect(await fs.readFile("/assets/root.txt")).toBe("root");
  });

  it("skips unsupported paths without signing or fetching them", async () => {
    const fakeFetch = makeFetch([
      {
        path: "_screenshots_/expected.png",
        readUrl: "https://storage.example.com/screenshot",
        size: 1,
      },
      ...[
        "_runnerRecordings_/session.mp4",
        "_mediaEdits_/clip.mp4",
        "nested/_RUNNERRECORDINGS_/session.mp4",
        "nested/_mediaedits_/clip.mp4",
      ].map((path) => ({
        path,
        readUrl: `https://storage.example.com/${path}`,
        size: 10,
      })),
      {
        path: "vpn/client.ovpn",
        readUrl: "https://storage.example.com/ovpn",
        size: 1,
      },
      {
        path: "C:/Windows/system32/config",
        readUrl: "https://storage.example.com/windows",
        size: 1,
      },
      {
        path: "folders/",
        readUrl: "https://storage.example.com/folder",
        size: 0,
      },
      {
        path: "../escape.txt",
        readUrl: "https://storage.example.com/escape",
        size: 1,
      },
      {
        path: "ovpn/readme.txt",
        readUrl: "https://storage.example.com/ovpn-readme",
        size: 6,
      },
      {
        path: "bad\0name.txt",
        readUrl: "https://storage.example.com/null-byte",
        size: 1,
      },
      {
        path: "safe.txt",
        readUrl: "https://storage.example.com/safe",
        size: 4,
      },
    ]);

    const result = await createPlatformClient("qawolf_key", {
      baseUrl: "https://test.qawolf.com",
      fetch: fakeFetch.fetch,
      fs,
    }).syncTeamStorageAssets(assetsDir);

    expect(result).toEqual({
      ok: true,
      value: { downloadedCount: 1, reusedCount: 0, skippedCount: 11 },
    });
    expect(fakeFetch.signedPaths).toEqual(["safe.txt"]);
    expect(fakeFetch.assetUrls).toEqual(["https://storage.example.com/safe"]);
    expect(await fs.readFile("/assets/safe.txt")).toBe("safe");
  });
});

const updatedAt = "2026-01-01T00:00:00.000Z";

function makeFetch(files: Omit<StoredFile, "updatedAt">[]) {
  return makeTeamStorageFetch(
    files.map((file) => ({ ...file, updatedAt })),
    { body: assetBody },
  );
}

function assetBody(url: string): string {
  if (url.endsWith("/root")) return "root";
  if (url.endsWith("/nested")) return "nested";
  if (url.endsWith("/ovpn-readme")) return "readme";
  if (url.endsWith("/safe")) return "safe";
  return "unexpected";
}
