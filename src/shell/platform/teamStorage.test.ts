import { describe, expect, it } from "bun:test";

import { makeCallPublicApiMock } from "./createPlatformClient.testUtils.js";
import {
  listTeamStorageFiles,
  requestTeamStorageReadUrl,
} from "./teamStorage.js";

describe("listTeamStorageFiles", () => {
  it("reads every page of file.list in the team's workspace", async () => {
    const callPublicApi = makeCallPublicApiMock()
      .mockResolvedValueOnce({
        ok: true,
        value: {
          files: [
            {
              filePath: "one.txt",
              size: 1,
              updatedAt: "2026-12-01T00:00:00.000Z",
            },
          ],
          nextCursor: "page-2",
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        value: {
          files: [
            {
              filePath: "fixtures/two.txt",
              size: 2,
              updatedAt: "2026-12-02T00:00:00.000Z",
            },
          ],
        },
      });

    const result = await listTeamStorageFiles(callPublicApi, {
      teamId: "team_123",
    });

    expect(result).toEqual({
      ok: true,
      value: [
        { path: "one.txt", size: 1, updatedAt: "2026-12-01T00:00:00.000Z" },
        {
          path: "fixtures/two.txt",
          size: 2,
          updatedAt: "2026-12-02T00:00:00.000Z",
        },
      ],
    });
    expect(callPublicApi.mock.calls.map(([contract]) => contract.name)).toEqual(
      ["file.list", "file.list"],
    );
    expect(callPublicApi.mock.calls.map(([, input]) => input)).toEqual([
      { limit: 1000, workspaceId: "team_123" },
      { cursor: "page-2", limit: 1000, workspaceId: "team_123" },
    ]);
  });

  it("stops at the first page that fails", async () => {
    const callPublicApi = makeCallPublicApiMock().mockResolvedValue({
      error: "QA Wolf API rejected the file.list request (HTTP 403).",
      ok: false,
    });

    const result = await listTeamStorageFiles(callPublicApi, {
      teamId: "team_123",
    });

    expect(result).toEqual({
      error: "QA Wolf API rejected the file.list request (HTTP 403).",
      ok: false,
    });
  });
});

describe("requestTeamStorageReadUrl", () => {
  it("signs a read URL for the file in the team's workspace", async () => {
    const callPublicApi = makeCallPublicApiMock().mockResolvedValue({
      ok: true,
      value: {
        expiresAt: "2026-12-14T13:00:00.000Z",
        filePath: "fixtures/two.txt",
        path: "fixtures/two.txt",
        readUrl: "https://storage.example.com/two?sig=1",
      },
    });

    const result = await requestTeamStorageReadUrl(callPublicApi, {
      path: "fixtures/two.txt",
      teamId: "team_123",
    });

    expect(result).toEqual({
      ok: true,
      value: "https://storage.example.com/two?sig=1",
    });
    expect(callPublicApi.mock.calls[0]?.[0].name).toBe("file.requestDownload");
    expect(callPublicApi.mock.calls[0]?.[1]).toEqual({
      filePath: "fixtures/two.txt",
      workspaceId: "team_123",
    });
  });
});
