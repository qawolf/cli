import { type AnswerKind, answerMarkerOf, settledMarker } from "./markers.js";
import { neutraliseLine } from "./neutralise.js";
import { clipWords, endSentence } from "./words.js";

const sayNote = (note: string) =>
  endSentence(neutraliseLine(clipWords(note, 34)));

/** One reply when a later commit or an answer settles a finding. */
export function renderSettledReply({
  commit,
  how,
  note,
  replyTo,
}: {
  commit: string;
  how: "answered" | "fixed" | "left";
  note: string;
  /** The reply that settled it, when one did. */
  replyTo?: number | undefined;
}): string {
  const opening = how === "fixed" ? `Fixed in ${commit}.` : "OK, resolved.";
  const marker =
    replyTo === undefined ? "" : `${answerMarkerOf(replyTo, "settle")}\n`;
  return `${settledMarker}\n${marker}${opening} ${sayNote(note)}`;
}

/** An answer that leaves the finding open. `note` is the agent's. */
export function renderAnswer({
  kind,
  note = "",
  opening = "",
  replyTo,
}: {
  kind: Exclude<AnswerKind, "settle">;
  note?: string;
  /** Ours, so it is posted as it is. */
  opening?: string;
  replyTo: number;
}): string {
  const text = [opening, note && sayNote(note)].filter(Boolean).join(" ");
  return `${answerMarkerOf(replyTo, kind)}\n${text}`;
}
