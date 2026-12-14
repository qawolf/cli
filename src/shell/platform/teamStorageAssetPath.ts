import { isAbsolute, normalize, sep } from "node:path";

const excludedDirectories = [
  "_screenshots_",
  "_runnerRecordings_",
  "_mediaEdits_",
];
const excludedSegments = new Set(
  excludedDirectories.map((name) => name.toLowerCase()),
);

export function safeAssetPath(path: string): string | undefined {
  if (
    !path ||
    path.endsWith("/") ||
    path.includes("\\") ||
    /\p{Cc}/u.test(path) ||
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
