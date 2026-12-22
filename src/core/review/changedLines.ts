type NewFileLine = { isAdded: boolean; line: number };

const hunkHeader = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

/**
 * Follows the counts in each hunk's header, so code that itself looks like a
 * header, a removal or an addition is never mistaken for one.
 */
function newFileLinesOf(patch: string): NewFileLine[] {
  const lines: NewFileLine[] = [];
  let next = 0;
  let oldLeft = 0;
  let newLeft = 0;
  for (const text of patch.split("\n")) {
    if (oldLeft <= 0 && newLeft <= 0) {
      const header = hunkHeader.exec(text);
      if (header === null) continue;
      oldLeft = Number(header[1] ?? 1);
      next = Number(header[2]);
      newLeft = Number(header[3] ?? 1);
      continue;
    }
    // "\ No newline at end of file" is about the line above it.
    if (text.startsWith("\\")) continue;
    if (text.startsWith("-")) {
      oldLeft -= 1;
      continue;
    }
    const isAdded = text.startsWith("+");
    lines.push({ isAdded, line: next });
    next += 1;
    newLeft -= 1;
    if (!isAdded) oldLeft -= 1;
  }
  return lines;
}

/**
 * The lines of the new file that a patch shows, added or not. GitHub accepts a
 * review comment on exactly these. A file with no patch has none.
 */
export function changedLinesOf(patch: string | undefined): ReadonlySet<number> {
  return new Set(newFileLinesOf(patch ?? "").map(({ line }) => line));
}

/** The lines the patch adds or changes, such as `3-5, 9`. Empty when it only removes. */
export function addedRangesOf(patch: string | undefined): string {
  const ranges: { end: number; start: number }[] = [];
  for (const { isAdded, line } of newFileLinesOf(patch ?? "")) {
    if (!isAdded) continue;
    const last = ranges.at(-1);
    if (last?.end === line - 1) last.end = line;
    else ranges.push({ end: line, start: line });
  }
  return ranges
    .map(({ end, start }) =>
      start === end ? String(start) : `${String(start)}-${String(end)}`,
    )
    .join(", ");
}
