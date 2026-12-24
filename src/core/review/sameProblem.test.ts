import { describe, expect, it } from "bun:test";

import { plainText } from "./plainText.js";
import { isSameProblem, type Remark } from "./sameProblem.js";

const file = "src/orders/import.ts";
const ours: Remark = {
  file,
  line: 40,
  text: "**Suggestion: Imported orders keep the old currency** When a shop changes its currency, `readRate` still returns the cached rate, so orders imported after that are stored with the wrong total.",
};
const theirs: Remark = {
  file,
  line: 40,
  text: `**Stale exchange rate**
\`readRate()\` returns a cached rate after the shop's currency changes. New imports store orders with a wrong total.
<details><summary>Prompt for AI</summary>Fix it <details>deeper</details> now</details>`,
};
const another: Remark = {
  file,
  line: 40,
  text: "**Unbounded query** This loads every customer row into memory. A large account can exhaust the worker, so read the table in pages.",
};

describe("the same problem in other words", () => {
  it.each([
    ["on the same line", ours, theirs, true],
    ["a few lines away", ours, { ...theirs, line: 42 }, true],
    ["far away", ours, { ...theirs, line: 60 }, false],
    ["in another file", ours, { ...theirs, file: "src/orders/list.ts" }, false],
    ["on a line that is gone", ours, { ...theirs, line: undefined }, false],
    ["about something else", ours, another, false],
    ["in too few words", ours, { ...theirs, text: "Wrong total?" }, false],
  ] as const)("is recognized or not: %s", (_, one, other, isSame) => {
    expect(isSameProblem(one, other)).toBe(isSame);
    expect(isSameProblem(other, one)).toBe(isSame);
  });
});

describe("the text of a comment", () => {
  it("leaves out what is folded or hidden", () => {
    expect(plainText(theirs.text)).toEndWith("with a wrong total.");
    expect(plainText("<!-- a --><sub>small</sub>Kept")).toBe("Kept");
  });
});
