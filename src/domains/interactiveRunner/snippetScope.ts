import { type RunFiles, runPackageJsonPath } from "@qawolf/api-contracts/v1";

import {
  checkSnippetFiles,
  describeRunFilesCheck,
  toCollectedPath,
} from "~/core/interactiveRunner/runFiles.js";
import { interactiveRunnerMessages } from "~/core/messages/index.js";
import { tsconfigPath } from "~/shell/interactiveRunner/collectRunFiles.js";

import type { InteractiveRunnerDeps } from "./deps.js";

export type SnippetScope =
  | { ok: true; filePath: string | undefined; files: RunFiles | undefined }
  | { ok: false; error: string };

/**
 * Where the runner places a snippet, so where its relative imports resolve
 * from: `./lib/pages` is `src/lib/pages`, whether or not a file is named.
 */
const snippetPath = "src/__qawolf_snippet.ts";

/** Travel with any import, so they alone mean the snippet reached nothing. */
const fixedPaths = new Set([runPackageJsonPath, tsconfigPath]);

/**
 * The scope a snippet is evaluated in. A runner holds no copy of the project, so
 * a snippet that touches the caller's own modules has to carry them: the named
 * file and everything it imports, and everything the snippet itself imports.
 */
export async function resolveSnippetScope(
  options: { code: string; contextFile: string | undefined },
  deps: Pick<InteractiveRunnerDeps, "collectRunFiles" | "cwd">,
): Promise<SnippetScope> {
  const filePath =
    options.contextFile === undefined
      ? undefined
      : toCollectedPath(deps.cwd, options.contextFile);
  // Every import, static or `import()`, spells the word, so a snippet without
  // it has nothing to carry and the project is not walked for it.
  const importing = /\bimport\b/.test(options.code);
  if (filePath === undefined && !importing) {
    return { filePath: undefined, files: undefined, ok: true };
  }

  const { files, unresolvedImports } = await deps.collectRunFiles(
    filePath === undefined ? [] : [filePath],
    importing ? { [snippetPath]: options.code } : {},
  );
  // The runner would answer `Cannot find module` for these anyway, under a path
  // the caller never wrote, so name the import itself before sending anything.
  const unresolved = unresolvedImports
    .filter(({ importingFilePath }) => importingFilePath === snippetPath)
    .map(({ importPath }) => importPath);
  if (unresolved.length > 0) {
    return {
      error: interactiveRunnerMessages.snippetImportsUnresolved(unresolved),
      ok: false,
    };
  }
  if (
    filePath === undefined &&
    Object.keys(files).every((path) => fixedPaths.has(path))
  ) {
    return { filePath: undefined, files: undefined, ok: true };
  }

  const check = checkSnippetFiles(files, filePath);
  if (check.type !== "ok") {
    return { error: describeRunFilesCheck(check), ok: false };
  }
  return { filePath, files, ok: true };
}
