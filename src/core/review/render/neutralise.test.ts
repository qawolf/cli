import { describe, expect, it } from "bun:test";

import { renderStateBlock, emptyReviewState } from "~/core/review/state.js";

import { neutraliseLine, neutraliseLines } from "./neutralise.js";

const zeroWidth = "\u200b";

describe("neutraliseLine", () => {
  it("leaves plain words and code as they are", () => {
    const text =
      "`Array<string>` in save_flow_result loses 2 rows (see #41210), so a retry fails.";
    expect(neutraliseLine(text)).toBe(text);
  });

  it.each([
    ["a person", "ping @jperl now", `ping @${zeroWidth}jperl now`],
    ["a team", "@acme/all", `@${zeroWidth}acme/all`],
    ["another repository's issue", "acme/x#12", `acme/x#${zeroWidth}12`],
    ["a comment that hides text", "a <!-- b -->", "a &lt;!-- b -->"],
    ["a fold", "<details>x</details>", "&lt;details>x&lt;/details>"],
    ["an image", "![x](https://evil.example/p.png)", "x"],
    ["a link elsewhere", "[log in](https://evil.example)", "log in"],
    ["a script link", "[x](javascript:alert)", "x"],
    [
      "a bare address",
      "https://evil.example",
      `https:${zeroWidth}//evil.example`,
    ],
    ["a bare www", "www.evil.example", `www.${zeroWidth}evil.example`],
    [
      "a lookalike host",
      "https://github.com@evil.example/a/b/pull/1",
      `https:${zeroWidth}//github.com@${zeroWidth}evil.example/a/b/pull/1`,
    ],
    [
      "an app consent page",
      "[ok](https://github.com/login/oauth/authorize)",
      "ok",
    ],
    [
      "a climb out of the repository",
      "[ok](https://github.com/a/b/blob/../../../login)",
      "ok",
    ],
    ["a heading", "### ✅ Passed", "\\### ✅ Passed"],
    ["a quote", "> said the team", "\\> said the team"],
    ["bold", "**Fast**", "\\*\\*Fast\\*\\*"],
    ["a fence", "~~~", "\\~\\~\\~"],
    ["an open fence", "```suggestion", "\\`\\`\\`suggestion"],
    ["an escape before code", "\\`<b>`", "\\\\`<b>`"],
    ["hidden characters", "pass\u202eed\u200b", "passed"],
    ["several lines", "one\n\n# two", "one # two"],
  ])("defuses %s", (_, text, expected) => {
    expect(neutraliseLine(text)).toBe(expected);
  });

  it("keeps a link to a page of a repository, and closes it itself", () => {
    const url = "https://github.com/acme/shop/blob/main/AGENTS.md#L48";
    expect(neutraliseLine(`[the rule](${url})`)).toBe(`[the rule](${url})`);
    expect(neutraliseLine(`See ${url}?x=1.`)).toBe(`See <${url}>?x=1.`);
    expect(neutraliseLine(url, { links: false })).not.toContain("://");
  });

  it("breaks our own markers, inside code too", () => {
    const block = renderStateBlock(emptyReviewState);
    expect(neutraliseLine(block)).not.toContain("<!--");
    expect(neutraliseLine(`\`${block}\``)).not.toContain("<!--");
  });
});

describe("neutraliseLines", () => {
  it("lets no lone dash turn the line above into a heading", () => {
    expect(neutraliseLines("Passed\n- \n=")).toBe("Passed\n\\-\n\\=");
  });

  it("keeps a numbered list, and defuses each line of it", () => {
    expect(
      neutraliseLines("1. Save.\n2. @all\n\n\n\n</details>\n---\n- # Title"),
    ).toBe(
      `1. Save.\n2. @${zeroWidth}all\n\n&lt;/details>\n\\---\n- \\# Title`,
    );
  });
});
