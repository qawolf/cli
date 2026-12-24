import { type AnswerKind, answerMarkerOf, settledMarker } from "./markers.js";
import { neutraliseLine } from "./neutralise.js";
import { clipWords, endSentence } from "./words.js";

const sayNote = (note: string) =>
  endSentence(neutraliseLine(clipWords(note, 34)));

/** One reply when a later commit or an answer settles a finding. */
export function renderSettledReply({
  commit,
  how,
  isOurThread = true,
  note,
  replyTo,
}: {
  commit: string;
  how: "answered" | "deferred" | "fixed" | "left";
  isOurThread?: boolean;
  note: string;
  /** The reply that settled it, when one did. */
  replyTo?: number | undefined;
}): string {
  const isDeferred = how === "deferred";
  const openings = {
    answered: isOurThread
      ? "OK, resolved."
      : "OK, this no longer blocks my review.",
    deferred:
      "OK, not in this pull request. A person decides if it can merge without the fix.",
    fixed: `Fixed in ${commit}.`,
    left: "OK, resolved.",
  };
  return [
    isDeferred ? undefined : settledMarker,
    replyTo === undefined
      ? undefined
      : answerMarkerOf(replyTo, isDeferred ? "defer" : "settle"),
    `${openings[how]} ${sayNote(note)}`,
  ]
    .filter((line) => line !== undefined)
    .join("\n");
}

export const stillOpenIn = (commit: string) => `Still open in ${commit}.`;

export function renderStillOpen({
  commit,
  note,
  replyTo,
}: {
  commit: string;
  note: string;
  replyTo: number | undefined;
}): string {
  const text = `${stillOpenIn(commit)} ${sayNote(note)}`;
  return replyTo === undefined
    ? text
    : `${answerMarkerOf(replyTo, "still-open")}\n${text}`;
}

/** An answer that leaves the finding open. `note` is the agent's. */
export function renderAnswer({
  kind,
  note = "",
  opening = "",
  replyTo,
}: {
  kind: Exclude<AnswerKind, "defer" | "settle" | "still-open">;
  note?: string;
  /** Ours, so it is posted as it is. */
  opening?: string;
  replyTo: number;
}): string {
  const text = [opening, note && sayNote(note)].filter(Boolean).join(" ");
  return `${answerMarkerOf(replyTo, kind)}\n${text}`;
}
