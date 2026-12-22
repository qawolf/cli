export function countWords(text: string): number {
  return text.split(/\s+/).filter((word) => word !== "").length;
}

/** Keeps the whole sentences that fit, or cuts the first one short. */
export function clipWords(text: string, limit: number): string {
  if (countWords(text) <= limit) return text.trim();
  let kept = "";
  for (const sentence of text.trim().split(/(?<=[.!?])\s+/)) {
    const longer = kept === "" ? sentence : `${kept} ${sentence}`;
    if (countWords(longer) > limit) break;
    kept = longer;
  }
  if (kept !== "") return kept;
  const cut = text.trim().split(/\s+/).slice(0, limit).join(" ");
  const isCodeOpen = (cut.match(/`/g) ?? []).length % 2 === 1;
  return `${cut.replace(/[,;:.]$/, "")}${isCodeOpen ? "`" : ""}…`;
}

const plainOpeners =
  /^(A|All|An|Any|Each|Every|If|It|Its|No|One|Only|Some|That|The|There|These|They|This|Those|Two|When)\b/;

/** For text that goes on after a label, as in "Slow: it changes…". A name keeps its capital. */
export function continueSentence(text: string): string {
  const fragment = text.trim().replace(/(?<!\.)\.$/, "");
  return plainOpeners.test(fragment)
    ? fragment.charAt(0).toLowerCase() + fragment.slice(1)
    : fragment;
}

/** `getUser fails` keeps its small letter: it is a name in the code. */
export function startSentence(text: string): string {
  const fragment = text.trim().replace(/(?<!\.)\.$/, "");
  return /^[a-z]+\b/.test(fragment)
    ? fragment.charAt(0).toUpperCase() + fragment.slice(1)
    : fragment;
}

export function endSentence(text: string): string {
  return /[.!?…]$/.test(text) ? text : `${text}.`;
}
