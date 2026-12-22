const lockfiles = new Set([
  "bun.lock",
  "bun.lockb",
  "cargo.lock",
  "composer.lock",
  "gemfile.lock",
  "go.sum",
  "npm-shrinkwrap.json",
  "package-lock.json",
  "packages.lock.json",
  "pipfile.lock",
  "pnpm-lock.yaml",
  "podfile.lock",
  "poetry.lock",
  "pubspec.lock",
  "uv.lock",
  "yarn.lock",
]);
const generated =
  /(^|\/)(__generated__|__snapshots__|dist|generated|node_modules|vendor)\/|\.(generated|gen|min|pb)\.[a-z]+$|\.(map|snap)$|_pb2?\.[a-z]+$/;

/**
 * A lockfile or a file a tool wrote. It is left out of the diff, but never out
 * of the list of files: the name alone must not be a way to hide code.
 */
export function isGeneratedFile(path: string): boolean {
  const lower = path.toLowerCase();
  return (
    lockfiles.has(lower.slice(lower.lastIndexOf("/") + 1)) ||
    generated.test(lower)
  );
}
