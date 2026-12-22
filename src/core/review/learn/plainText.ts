const hiddenComment = /<!--.*?(?:-->|$)/g;
/** What turns the start of a list item into a heading, a second bullet, a quote, a rule or a code block. */
const leadingMarker = /^(?:(?:#{1,6}|[-+*=_]+|\d+[.)])(?: |$)|>|```+|~~~+)/;

/** One line that stays one line of plain text wherever it is put. */
export function toOneLine(text: string): string {
  const next = text
    .replace(/\s+/g, " ")
    .replace(/\p{C}/gu, "")
    .replace(hiddenComment, "")
    .trim()
    .replace(leadingMarker, "");
  // Taking one thing out can put another together, so repeat until nothing changes.
  return next === text ? text : toOneLine(next);
}

const zeroWidthSpace = "\u200b";

/** Still reads the same, but GitHub pings nobody, links nothing and closes no issue. */
export function withoutPings(text: string): string {
  return text.replace(
    /@|#(?=\d)|\bGH-(?=\d)|:(?=\/\/)/gi,
    `$&${zeroWidthSpace}`,
  );
}

export function cutToFit(text: string, limit: number): string {
  if (text.length <= limit) return text.replace(/\.$/, "");
  const cut = text.slice(0, limit);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 30)).trimEnd()}…`;
}

/** For text of others in a pull request's body. */
export function toSafeMarkdown(text: string): string {
  return withoutPings(toOneLine(text)).replace(/[\\`*_~[\]<>|&]/g, "\\$&");
}
