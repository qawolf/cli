import { type ChangedFile, namesOf } from "./changedFile.js";
import type { FindingState } from "./state.js";

export function findingsThatLeft({
  files,
  findings,
  isListCut,
}: {
  files: readonly ChangedFile[];
  findings: readonly FindingState[];
  isListCut: boolean;
}): FindingState[] {
  if (isListCut) return [];
  const changed = new Set(files.flatMap(namesOf));
  return findings.filter(({ commentId, file, status }) => {
    const wasOnChangedLine = commentId !== undefined;
    const isUnsettled = status === "open" || status === "disputed";
    return wasOnChangedLine && isUnsettled && !changed.has(file);
  });
}
