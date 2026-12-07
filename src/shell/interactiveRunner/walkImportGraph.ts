import type { RunFiles } from "@qawolf/api-contracts/v1";

import type { TsconfigPaths } from "~/core/aliasImports/tsconfigPaths.js";
import { getImports } from "~/core/interactiveRunner/getImports.js";
import { resolveImportPath } from "~/core/interactiveRunner/resolveImportPath.js";

type UnresolvedImport = {
  importingFilePath: string;
  importPath: string;
};

export type CollectedRunFiles = {
  files: RunFiles;
  unresolvedImports: UnresolvedImport[];
};

/**
 * Code walked for its imports but never shipped, like a snippet. It stays apart
 * from the files on disk, so one placed where a real file is masks nothing.
 */
type VirtualRoot = { content: string; path: string };

export async function walkImportGraph(options: {
  held: ReadonlySet<string>;
  readFile: (path: string) => Promise<string>;
  roots: readonly string[];
  tsconfigPaths: TsconfigPaths | undefined;
  virtualRoots: readonly VirtualRoot[];
}): Promise<CollectedRunFiles> {
  const { default: typescript } = await import("typescript");

  const files: RunFiles = {};
  const unresolved = new Map<string, UnresolvedImport>();
  const visited = new Set(options.roots);
  let level = [...options.roots];
  let virtualLevel = options.virtualRoots;

  while (level.length > 0 || virtualLevel.length > 0) {
    const read = await Promise.all(
      level.map(async (path) => ({
        content: await options.readFile(path),
        path,
      })),
    );
    for (const { content, path } of read) files[path] = content;
    const loaded = [...virtualLevel, ...read];
    virtualLevel = [];

    const next: string[] = [];
    for (const { content, path } of loaded) {
      for (const importPath of getImports({
        content,
        path,
        tsconfigPaths: options.tsconfigPaths,
        typescript,
      })) {
        const resolved = resolveImportPath({
          importPath,
          importingFilePath: path,
          repositoryFilePaths: options.held,
          tsconfigPaths: options.tsconfigPaths,
        });
        if (resolved.type === "not-a-repository-import") continue;
        if (resolved.type === "unresolved-repository-import") {
          unresolved.set(`${path}\u0000${importPath}`, {
            importPath,
            importingFilePath: path,
          });
          continue;
        }
        if (visited.has(resolved.path)) continue;
        visited.add(resolved.path);
        next.push(resolved.path);
      }
    }
    level = next;
  }

  return { files, unresolvedImports: [...unresolved.values()] };
}
