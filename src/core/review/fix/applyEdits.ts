export type LineEdit = {
  endLine: number;
  replacement: string;
  startLine: number;
};

export type EditedFile =
  | { content: string; type: "edited" }
  | { reason: string; type: "refused" };

const refuse = (reason: string): EditedFile => ({ reason, type: "refused" });

/**
 * Replaces whole lines, by their numbers in the reviewed commit. It applies all
 * edits or none: half a fix is worse than the finding. An empty replacement
 * removes the lines.
 */
export function applyEdits({
  content,
  edits,
}: {
  content: string;
  edits: readonly LineEdit[];
}): EditedFile {
  const lineEnding = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  const endsWithNewline = lines.at(-1) === "";
  const lineCount = endsWithNewline ? lines.length - 1 : lines.length;

  const fromTheEnd = [...edits].sort((a, b) => b.startLine - a.startLine);
  let firstEditedLine = Number.POSITIVE_INFINITY;
  for (const { endLine, replacement, startLine } of fromTheEnd) {
    if (startLine < 1 || endLine < startLine)
      return refuse("An edit has an empty range.");
    if (endLine > lineCount)
      return refuse(`An edit is past the end of the file, line ${lineCount}.`);
    if (endLine >= firstEditedLine) return refuse("Two edits overlap.");
    firstEditedLine = startLine;
    const newLines =
      replacement === ""
        ? []
        : replacement.replace(/\r?\n$/, "").split(/\r?\n/);
    lines.splice(startLine - 1, endLine - startLine + 1, ...newLines);
  }

  const edited = lines.join(lineEnding);
  return edited === content
    ? refuse("The edits change nothing.")
    : { content: edited, type: "edited" };
}
