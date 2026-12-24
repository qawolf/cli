import { describe, expect, it } from "bun:test";

import type { Finding } from "~/core/review/result.js";

import { renderFinding } from "./finding.js";
import { countWords } from "./words.js";

const links = {
  headSha: "4e1c9d2aaaa",
  pullRequest: 12,
  repository: "acme/shop",
  serverUrl: "https://github.com",
};
const id = "0123456789ab";
const later = {
  answersReplies: true,
  fixesBlocking: true,
  fixesSuggestions: true,
};
const today = {
  answersReplies: false,
  fixesBlocking: false,
  fixesSuggestions: false,
};
const render = (finding: Finding, abilities = today) =>
  renderFinding({ abilities, finding, id, links }).replace(/^<!--.*-->\n/, "");

const blocking: Finding = {
  file: "src/results.ts",
  level: "blocking",
  line: 39,
  title: "Cancelled flows stay “Running” on the run page",
  why: "Cancelling a run changes the run, but not the flows in it.",
};
const suggest = (replacement: string, startLine = 39): Finding => ({
  ...blocking,
  fix: {
    edits: [{ endLine: 39, file: "src/results.ts", replacement, startLine }],
    kind: "edits",
    summary: "Mark them as Cancelled.",
  },
  level: "suggestion",
});

describe("renderFinding", () => {
  it("doesn't post where the review saw that it happens", () => {
    const seenHere = "Everyone who cancels a run, from `src/run.ts:12`.";
    expect(render({ ...blocking, seenHere })).toBe(render(blocking));
  });

  it("shows the fix it is making and the rule it came from, once it can fix", () => {
    const finding: Finding = {
      ...blocking,
      fix: {
        edits: [{ endLine: 1, file: "a.ts", replacement: "", startLine: 1 }],
        kind: "edits",
        summary:
          "One result per run and flow, so a second save replaces the first.",
      },
      rule: {
        file: "AGENTS.md",
        line: 48,
        text: "Anything a worker does must be safe to run twice.",
      },
    };
    expect(render(finding, later))
      .toBe(`**Blocking: Cancelled flows stay “Running” on the run page**

Cancelling a run changes the run, but not the flows in it.

I’m fixing this now: one result per run and flow, so a second save replaces the first.

<sub>From [AGENTS.md](https://github.com/acme/shop/blob/HEAD/AGENTS.md#L48): “Anything a worker does must be safe to run twice.”</sub>`);
  });

  it("asks its question, and offers a fix only when replies are read", () => {
    const question = "Should they show as Cancelled, or not at all?";
    const finding: Finding = {
      ...blocking,
      fix: { kind: "question", question },
    };
    expect(render(finding)).toEndWith(question);
    expect(render(finding, later)).toEndWith(
      `${question} Reply and I’ll fix it.`,
    );
  });

  it("suggests code only for exactly the commented lines", () => {
    expect(render(suggest("a();\n"))).toEndWith("```suggestion\na();\n```");
    expect(render(suggest(""))).toEndWith("```suggestion\n```");
    expect(render(suggest("a();", 38))).toEndWith(
      "To fix it: Mark them as Cancelled.",
    );
  });

  it("lets no code close the suggestion early", () => {
    expect(render(suggest("````\n@all"))).toEndWith(
      "`````suggestion\n````\n@all\n`````",
    );
  });

  it("stays within the word limits", () => {
    const long = "A worker saves it again and again. ".repeat(40);
    const finding = {
      ...suggest("a();"),
      rule: { file: "AGENTS.md", text: long.slice(0, 500) },
      title: long.slice(0, 150),
      why: long,
    };
    const text = (body: string) => body.replace(/```[\s\S]*?```/, "");
    expect(countWords(text(render(finding)))).toBeLessThanOrEqual(45);
    expect(
      countWords(render({ ...finding, fix: undefined, level: "blocking" })),
    ).toBeLessThanOrEqual(80);
  });

  it("can't be broken out of by a file name", () => {
    const body = render({
      ...blocking,
      rule: { file: "a](https://evil.example) <img>.md", text: "x" },
    });
    expect(body).toContain(
      "(https://github.com/acme/shop/blob/HEAD/a%5D%28https%3A//evil.example%29%20%3Cimg%3E.md)",
    );
    expect(body).not.toContain("<img");
  });
});
