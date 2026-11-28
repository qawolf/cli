import { isTimeoutError } from "~/core/errors.js";

export type ArtifactDownload =
  | { bytes: Uint8Array; status: "available" }
  | {
      status:
        | "expired-url"
        | "not-found"
        | "timed-out"
        | "too-large"
        | "unavailable";
    };

const traceLimit = 75 * 1024 * 1024;
// Covers the whole transfer: 75 MiB in two minutes requires ~5.24 Mbit/s.
const downloadTimeoutMs = 120_000;

function downloadFailure(error: unknown): ArtifactDownload {
  return { status: isTimeoutError(error) ? "timed-out" : "unavailable" };
}

async function responseFailure(response: Response): Promise<ArtifactDownload> {
  await response.body?.cancel().catch(() => undefined);
  if (response.status === 404) return { status: "not-found" };
  if (response.status === 401 || response.status === 403)
    return { status: "expired-url" };
  return { status: "unavailable" };
}

async function readBounded(
  response: Response,
  limit: number,
): Promise<ArtifactDownload> {
  if (!response.ok) return responseFailure(response);
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > limit) {
    await response.body?.cancel().catch(() => undefined);
    return { status: "too-large" };
  }
  if (!response.body) return { status: "unavailable" };

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let transferred = 0;
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    const chunk: unknown = next.value;
    if (!(chunk instanceof Uint8Array)) {
      await reader.cancel();
      return { status: "unavailable" };
    }
    transferred += chunk.byteLength;
    if (transferred > limit) {
      await reader.cancel();
      return { status: "too-large" };
    }
    chunks.push(chunk);
  }
  return { bytes: Buffer.concat(chunks), status: "available" };
}

export async function downloadTrace(
  url: string,
  fetchImpl: typeof globalThis.fetch = globalThis.fetch,
): Promise<ArtifactDownload> {
  try {
    const signal = AbortSignal.timeout(downloadTimeoutMs);
    const response = await fetchImpl(url, { redirect: "follow", signal });
    return await readBounded(response, traceLimit);
  } catch (error) {
    return downloadFailure(error);
  }
}
