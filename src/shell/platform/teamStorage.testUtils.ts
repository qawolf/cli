import superjson from "superjson";

/** A stored file and the URL `file.requestDownload` signs for it. */
export type StoredFile = {
  path: string;
  readUrl: string;
  size: number;
  updatedAt: string;
};

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
  });
}

const trpcData = (value: unknown) =>
  json({ result: { data: superjson.serialize(value) } });

function queryInput(url: string): Record<string, unknown> {
  return superjson.parse(new URL(url).searchParams.get("input") ?? "{}");
}

/**
 * A fetch that answers the identity probe, `file.list`,
 * `file.requestDownload` and the signed read URLs, recording which of each it
 * served.
 */
export function makeTeamStorageFetch(
  files: readonly StoredFile[],
  opts: {
    body?: (url: string) => string;
    failAssetFetches?: boolean;
    /** Paths file.requestDownload answers 404 for, as for a deleted file. */
    unsigned?: readonly string[];
  } = {},
): {
  assetUrls: string[];
  fetch: typeof globalThis.fetch;
  signedPaths: string[];
} {
  const assetUrls: string[] = [];
  const signedPaths: string[] = [];
  const fetch = async (input: string | URL | Request): Promise<Response> => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (url.includes("/api/v0/identity")) {
      return json({
        team: {
          createdAt: "2024-01-01T00:00:00.000Z",
          id: "team_123",
          name: "Test Team",
        },
      });
    }

    if (url.includes("/api/trpc/public.file.list")) {
      return trpcData({
        files: files.map(({ path, size, updatedAt }) => ({
          filePath: path,
          size,
          updatedAt,
        })),
      });
    }

    if (url.includes("/api/trpc/public.file.requestDownload")) {
      const { filePath } = queryInput(url) as { filePath: string };
      signedPaths.push(filePath);
      const file = files.find((candidate) => candidate.path === filePath);
      if (file === undefined || opts.unsigned?.includes(filePath) === true) {
        return new Response("not found", { status: 404 });
      }
      return trpcData({
        expiresAt: "2026-12-14T13:00:00.000Z",
        filePath,
        path: filePath,
        readUrl: file.readUrl,
      });
    }

    assetUrls.push(url);
    if (opts.failAssetFetches === true) {
      return new Response("unexpected", { status: 500 });
    }
    return new Response(opts.body?.(url) ?? "unexpected");
  };

  return {
    assetUrls,
    fetch: fetch as unknown as typeof globalThis.fetch,
    signedPaths,
  };
}
