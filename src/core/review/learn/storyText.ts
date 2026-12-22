import type { ChangedFile } from "~/core/review/changedFile.js";

const maxPatchLength = 20_000;
const maxDiffLength = 150_000;

export function cut(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length)}\n[cut]` : text;
}

/** Without hidden text, which people never read and so never agreed to. */
export function visibleText(body: string | undefined): string {
  return (body ?? "").replace(/<!--[\s\S]*?(?:-->|$)/g, "").trim();
}

/** A long file is left out whole, and says so. */
export function renderDiff(
  files: readonly Pick<ChangedFile, "patch" | "path">[],
): string {
  let left = maxDiffLength;
  return files
    .map(({ patch, path }) => {
      const name = JSON.stringify(path);
      if (patch === undefined) return `File ${name}: no text to show`;
      if (patch.length > Math.min(left, maxPatchLength))
        return `File ${name}: left out, too long`;
      left -= patch.length;
      return `File ${name}:\n${patch}`;
    })
    .join("\n\n");
}
