type Options = {
  /** Off inside a link's own text, where a second link would break the first. */
  links?: boolean;
};

const zeroWidth = "\u200b";
const codeSpan = /(`+)(?!`)([^\n]*?[^`\n])\1(?!`)/;
const markdownLink = /!?\[([^[\]\n]*)\]\(([^()\s]*)[^()\n]*\)/;
/** Pages of a repository only: github.com also serves sign-in and app consent pages. */
const gitHubUrl =
  /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:blob|commit|issues|pull|tree)\/[\w./#-]*[\w/]/;
const token = new RegExp(
  [codeSpan, markdownLink, gitHubUrl].map(({ source }) => source).join("|"),
  "g",
);
const wholeGitHubUrl = new RegExp(`^${gitHubUrl.source}$`);

function isAllowedUrl(url: string): boolean {
  return wholeGitHubUrl.test(url) && !url.includes("..");
}

function escapeText(text: string): string {
  return (
    text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/[\\`*[\]~|$]/g, "\\$&")
      .replace(/(?<![A-Za-z0-9])_|_(?![A-Za-z0-9])/g, "\\_")
      .replace(/@/g, `@${zeroWidth}`)
      .replace(/:\/\//g, `:${zeroWidth}//`)
      .replace(/www\./gi, `$&${zeroWidth}`)
      // Right before a link, it would make an image.
      .replace(/!$/, "\\!")
      .replace(/(?<=\w)#(?=\d)/g, `#${zeroWidth}`)
  );
}

function writeCode(code: string): string {
  const runs = code.match(/`+/g) ?? [];
  const fence = "`".repeat(
    Math.max(0, ...runs.map(({ length }) => length)) + 1,
  );
  const pad = /^`|`$/.test(code) ? " " : "";
  const safe = code.replace(/<!--/g, `<${zeroWidth}!--`);
  return `${fence}${pad}${safe}${pad}${fence}`;
}

function neutraliseInline(text: string, { links = true }: Options): string {
  let written = "";
  let end = 0;
  for (const match of text.matchAll(token)) {
    const [whole, , code, label, url] = match;
    written += escapeText(text.slice(end, match.index));
    end = match.index + whole.length;
    if (code !== undefined) written += writeCode(code);
    else if (label !== undefined && url !== undefined)
      written +=
        links && isAllowedUrl(url)
          ? `[${escapeText(label)}](${url})`
          : escapeText(label);
    // The angle brackets end the link here. Without them GitHub reads on.
    else
      written +=
        links && isAllowedUrl(whole) ? `<${whole}>` : escapeText(whole);
  }
  return written + escapeText(text.slice(end));
}

/**
 * Makes one line of the agent's text safe to post. A pull request can talk an
 * agent into writing anything, so nothing here can ping a person, hide text,
 * forge one of our markers, leave GitHub or start a heading, a quote or a fence.
 * `code` in backticks stays code.
 */
export function neutraliseLine(text: string, options: Options = {}): string {
  const line = text
    .replace(/\s+/g, " ")
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .trim();
  return neutraliseInline(line, options)
    .replace(/^[#>+=-]/, "\\$&")
    .replace(/^(\d+)([.)])/, "$1\\$2");
}

/** The same for text of several lines. Numbered and bulleted lists stay lists. */
export function neutraliseLines(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const item = /^\s*(\d{1,3}[.)]|[-*+])\s+(\S.*)$/.exec(line);
      return item
        ? `${item[1] ?? "-"} ${neutraliseLine(item[2] ?? "")}`
        : neutraliseLine(line);
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
