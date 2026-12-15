import { describe, expect, it, mock } from "bun:test";
import { join } from "node:path";

import { makeAuthCtx } from "~/shell/commandContext.testUtils.js";
import { exitCodes } from "~/shell/exit.js";

import {
  type FileUploadDeps,
  type FileUploadOptions,
  handleFileUpload,
} from "./upload.js";

const contentType = "application/octet-stream";

const requested = (filePath: string) => ({
  ok: true as const,
  value: {
    contentType,
    expiresAt: "2026-12-14T13:00:00.000Z",
    filePath,
    path: filePath,
    uploadUrl: `https://storage.example/${filePath}?sig=1`,
  },
});

async function setUp() {
  const auth = makeAuthCtx();
  const { fs } = auth.ctx;
  await fs.mkdir("/work/fixtures/audio", { recursive: true });
  await fs.writeFile("/work/journeys.csv", "a,b");
  await fs.writeFile("/work/fixtures/users.csv", "u");
  await fs.writeFile("/work/fixtures/audio/voice.wav", "w");
  auth.callPublicApi.mockImplementation((_contract, input) =>
    Promise.resolve(requested((input as { filePath: string }).filePath)),
  );
  return auth;
}

function makeDeps(): FileUploadDeps & {
  putFile: ReturnType<typeof mock<FileUploadDeps["putFile"]>>;
} {
  return {
    openFile: (path) => Promise.resolve(new Blob([path])),
    putFile: mock<FileUploadDeps["putFile"]>().mockResolvedValue({
      data: undefined,
      ok: true,
    }),
  };
}

const options = (
  paths: string[],
  overrides: Partial<FileUploadOptions> = {},
): FileUploadOptions => ({
  folder: undefined,
  paths,
  workspaceId: undefined,
  ...overrides,
});

describe("handleFileUpload", () => {
  it("requests a URL for the file and PUTs it there with the content type", async () => {
    const { callPublicApi, ctx, outputs } = await setUp();
    const deps = makeDeps();

    const result = await handleFileUpload(
      ctx,
      options(["/work/journeys.csv"], { folder: "data/", workspaceId: "ws_1" }),
      deps,
    );

    expect(result).toBeUndefined();
    expect(callPublicApi.mock.calls[0]?.[1]).toEqual({
      filePath: "data/journeys.csv",
      workspaceId: "ws_1",
    });
    expect(deps.putFile.mock.calls[0]?.[0]).toMatchObject({
      headers: { "Content-Type": contentType },
      url: "https://storage.example/data/journeys.csv?sig=1",
    });
    expect(outputs()).toEqual([
      {
        data: { files: [{ filePath: "data/journeys.csv", size: 18 }] },
        humanMessage: "Uploaded data/journeys.csv to team storage.",
      },
    ]);
  });

  it("uploads every file of a folder and of the other paths", async () => {
    const { callPublicApi, ctx, outputs } = await setUp();

    const result = await handleFileUpload(
      ctx,
      options(["/work/fixtures", "/work/journeys.csv"]),
      makeDeps(),
    );

    expect(result).toBeUndefined();
    expect(callPublicApi.mock.calls.map(([, input]) => input)).toEqual([
      { filePath: "fixtures/audio/voice.wav" },
      { filePath: "fixtures/users.csv" },
      { filePath: "journeys.csv" },
    ]);
    expect(outputs()[0]?.humanMessage).toBe(
      "Uploaded 3 files to team storage.",
    );
  });

  it("sends nothing when one path is refused", async () => {
    const { callPublicApi, ctx } = await setUp();
    await ctx.fs.writeFile("/work/it's.csv", "q");

    const result = await handleFileUpload(
      ctx,
      options(["/work/journeys.csv", "/work/it's.csv"]),
      makeDeps(),
    );

    expect(result).toMatchObject({ exitCode: exitCodes.invalidArgs });
    expect(result?.error).toStartWith(
      "/work/it's.csv cannot be uploaded to it's.csv:",
    );
    expect(callPublicApi).not.toHaveBeenCalled();
  });

  it("sends nothing when one file cannot be read", async () => {
    const { callPublicApi, ctx } = await setUp();
    const deps = makeDeps();
    deps.openFile = (path) =>
      Promise.resolve(path === "/work/it.csv" ? undefined : new Blob([path]));
    await ctx.fs.writeFile("/work/it.csv", "q");

    const result = await handleFileUpload(
      ctx,
      options(["/work/journeys.csv", "/work/it.csv"]),
      deps,
    );

    expect(result).toMatchObject({ exitCode: exitCodes.invalidArgs });
    expect(result?.error).toContain("/work/it.csv");
    expect(callPublicApi).not.toHaveBeenCalled();
  });

  it("starts no new upload after one fails, and says how many made it", async () => {
    const { callPublicApi, ctx } = await setUp();
    for (const name of ["a", "b", "c", "d", "e", "f"]) {
      await ctx.fs.writeFile(`/work/fixtures/${name}.csv`, name);
    }
    callPublicApi.mockImplementation((_contract, input) => {
      const { filePath } = input as { filePath: string };
      return Promise.resolve(
        filePath === "fixtures/b.csv"
          ? {
              error:
                "QA Wolf API rejected the file.requestUpload request (HTTP 403).",
              errorBody: "A folder QA Wolf keeps for its own data is refused.",
              exitCode: exitCodes.auth,
              ok: false,
            }
          : requested(filePath),
      );
    });

    const result = await handleFileUpload(
      ctx,
      options(["/work/fixtures"]),
      makeDeps(),
    );

    // The four uploads in flight finish; the rest never start.
    expect(callPublicApi).toHaveBeenCalledTimes(4);
    expect(result).toEqual({
      error: `Uploaded 3 of 8 files, then ${join("/work/fixtures", "b.csv")} failed: A folder QA Wolf keeps for its own data is refused. Run the same command again: it replaces the files already uploaded.`,
      exitCode: exitCodes.auth,
    });
  });

  it("reports a failed PUT as a network failure", async () => {
    const { ctx } = await setUp();
    const deps = makeDeps();
    deps.putFile.mockResolvedValue({
      error: { body: "<Code>ExpiredToken</Code>", kind: "http", status: 400 },
      ok: false,
    });

    const result = await handleFileUpload(
      ctx,
      options(["/work/journeys.csv"]),
      deps,
    );

    expect(result).toEqual({
      error:
        "/work/journeys.csv failed to upload: storage refused it (HTTP 400: ExpiredToken).",
      exitCode: exitCodes.network,
    });
  });
});
