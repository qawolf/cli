import { isAbsolute, normalize, sep } from "node:path";

const excludedDirectories = [
  "_screenshots_",
  "_runnerRecordings_",
  "_mediaEdits_",
];
export const excludePrefixes = excludedDirectories.map((name) => `${name}/`);
const excludedSegments = new Set(
  excludedDirectories.map((name) => name.toLowerCase()),
);

export function safeAssetPath(path: string): string | undefined {
  if (
    !path ||
    path.endsWith("/") ||
    path.includes("\\") ||
    path.includes("\0") ||
    path.includes(":") ||
    isAbsolute(path)
  ) {
    return undefined;
  }

  const segments = path.split("/");
  if (segments.some(isUnsafeSegment)) return undefined;

  const normalized = normalize(path);
  if (normalized.startsWith(`..${sep}`) || normalized === "..") {
    return undefined;
  }
  return normalized;
}

function isUnsafeSegment(segment: string): boolean {
  const normalized = segment.toLowerCase();
  return (
    segment === "" ||
    segment === "." ||
    segment === ".." ||
    excludedSegments.has(normalized) ||
    normalized === "screenshots" ||
    normalized === "ovpn" ||
    normalized.endsWith(".ovpn")
  );
}
