import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { createPlatformClient } from "./createPlatformClient.js";
import {
  makeTeamStorageFetch,
  type StoredFile,
} from "./teamStorage.testUtils.js";

let workDir = "";
let assetsDir = "";

beforeEach(async () => {
  workDir = await mkdtemp(join(tmpdir(), "qawolf-platform-assets-parts-"));
  assetsDir = join(workDir, "assets");
  await mkdir(assetsDir, { recursive: true });
});

afterEach(async () => {
  await rm(workDir, { recursive: true, force: true });
});

// A download streams through `<path>.part`, which can also be a stored file.
describe("PlatformClient.syncTeamStorageAssets with part-named files", () => {
  it("keeps a reused file named like another file's download part", async () => {
    const files = partNamedFiles("v1");
    await createPlatformClient("qawolf_key", {
      baseUrl: "https://test.qawolf.com",
      fetch: makePartNamedFetch(files).fetch,
    }).syncTeamStorageAssets(assetsDir);

    const result = await createPlatformClient("qawolf_key", {
      baseUrl: "https://test.qawolf.com",
      fetch: makePartNamedFetch(partNamedFiles("v2")).fetch,
    }).syncTeamStorageAssets(assetsDir);

    expect(result).toEqual({
      ok: true,
      value: { downloadedCount: 1, reusedCount: 1, skippedCount: 0 },
    });
    expect(await readFile(join(assetsDir, "data.csv"), "utf8")).toBe("data-v2");
    expect(await readFile(join(assetsDir, "data.csv.part"), "utf8")).toBe(
      "part",
    );
  });

  it("downloads a file and one named like its download part together", async () => {
    const result = await createPlatformClient("qawolf_key", {
      baseUrl: "https://test.qawolf.com",
      fetch: makePartNamedFetch(partNamedFiles("v1")).fetch,
    }).syncTeamStorageAssets(assetsDir);

    expect(result).toEqual({
      ok: true,
      value: { downloadedCount: 2, reusedCount: 0, skippedCount: 0 },
    });
    expect(await readFile(join(assetsDir, "data.csv"), "utf8")).toBe("data-v1");
    expect(await readFile(join(assetsDir, "data.csv.part"), "utf8")).toBe(
      "part",
    );
  });
});

function partNamedFiles(dataVersion: "v1" | "v2"): StoredFile[] {
  return [
    {
      path: "data.csv",
      readUrl: `https://storage.example.com/data-${dataVersion}`,
      size: 7,
      updatedAt:
        dataVersion === "v1"
          ? "2026-01-01T00:00:00.000Z"
          : "2026-01-02T00:00:00.000Z",
    },
    {
      path: "data.csv.part",
      readUrl: "https://storage.example.com/part",
      size: 4,
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ];
}

function makePartNamedFetch(files: StoredFile[]) {
  return makeTeamStorageFetch(files, {
    body: (url) => url.slice(url.lastIndexOf("/") + 1),
  });
}
