import { describe, expect, it } from "bun:test";
import { join } from "node:path";

import { makeMemoryFs } from "~/shell/fs.testUtils.js";

import { collectUploads } from "./collectUploads.js";

async function makeTree() {
  const fs = makeMemoryFs();
  await fs.mkdir("/work/fixtures/audio", { recursive: true });
  await fs.writeFile("/work/journeys.csv", "a,b");
  await fs.writeFile("/work/fixtures/users.csv", "u");
  await fs.writeFile("/work/fixtures/audio/voice.wav", "w");
  await fs.writeFile("/work/fixtures/.env", "x");
  await fs.mkdir("/work/empty", { recursive: true });
  return fs;
}

describe("collectUploads", () => {
  it("puts a file at the top of team storage under its own name", async () => {
    const fs = await makeTree();

    const result = await collectUploads(fs, ["/work/journeys.csv"], undefined);

    expect(result).toEqual({
      ok: true,
      value: [{ filePath: "journeys.csv", localPath: "/work/journeys.csv" }],
    });
  });

  it("puts a file into the folder it was given", async () => {
    const fs = await makeTree();

    const result = await collectUploads(fs, ["/work/journeys.csv"], "data/q3");

    expect(result).toEqual({
      ok: true,
      value: [
        { filePath: "data/q3/journeys.csv", localPath: "/work/journeys.csv" },
      ],
    });
  });

  it("keeps a folder's name and the paths of every file in it", async () => {
    const fs = await makeTree();

    const result = await collectUploads(fs, ["/work/fixtures"], "data");

    expect(result).toEqual({
      ok: true,
      value: [
        {
          filePath: "data/fixtures/.env",
          localPath: join("/work/fixtures", ".env"),
        },
        {
          filePath: "data/fixtures/audio/voice.wav",
          localPath: join("/work/fixtures", "audio", "voice.wav"),
        },
        {
          filePath: "data/fixtures/users.csv",
          localPath: join("/work/fixtures", "users.csv"),
        },
      ],
    });
  });

  it("skips symbolic links inside a folder", async () => {
    const fs = await makeTree();
    const withLink: typeof fs = {
      ...fs,
      readdirWithTypes: async (path) => [
        ...(await fs.readdirWithTypes(path)),
        { isDirectory: () => false, isFile: () => false, name: "link" },
      ],
    };

    const result = await collectUploads(
      withLink,
      ["/work/fixtures/audio"],
      undefined,
    );

    expect(result).toEqual({
      ok: true,
      value: [
        {
          filePath: "audio/voice.wav",
          localPath: join("/work/fixtures", "audio", "voice.wav"),
        },
      ],
    });
  });

  it("refuses a path that is not there", async () => {
    const fs = await makeTree();

    const result = await collectUploads(fs, ["/work/nope.csv"], undefined);

    expect(result).toEqual({
      error: "/work/nope.csv is not a file or folder.",
      ok: false,
    });
  });

  it("refuses a folder with no files", async () => {
    const fs = await makeTree();

    const result = await collectUploads(fs, ["/work/empty"], undefined);

    expect(result).toEqual({
      error: "/work/empty has no files to upload.",
      ok: false,
    });
  });

  it("refuses two files that would land on the same path", async () => {
    const fs = await makeTree();
    await fs.mkdir("/other", { recursive: true });
    await fs.writeFile("/other/journeys.csv", "c");

    const result = await collectUploads(
      fs,
      ["/work/journeys.csv", "/other/journeys.csv"],
      undefined,
    );

    expect(result).toEqual({
      error:
        "/work/journeys.csv and /other/journeys.csv would both upload to journeys.csv. Upload them in separate commands with different --folder values.",
      ok: false,
    });
  });
});
