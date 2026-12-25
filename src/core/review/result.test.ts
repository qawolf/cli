import { describe, expect, it } from "bun:test";

import {
  parseAnswerResult,
  parseLearnResult,
  parseReviewResult,
} from "./result.js";

const finding = {
  file: "src/checkout/gift-card.ts",
  level: "blocking",
  line: 20,
  title: "Use only what the cart costs.",
  why: "With a $50 card on a $30 cart, the customer loses $20.",
};
const review = {
  findings: [finding],
  lane: "slow",
  laneReason: "It changes what a customer is charged.",
  version: 1,
};

function reasonOf(value: unknown): string | undefined {
  const parsed = parseReviewResult(JSON.stringify(value));
  return parsed.type === "invalid" ? parsed.reason : undefined;
}

describe("parseReviewResult", () => {
  it("reads a review", () => {
    expect(parseReviewResult(JSON.stringify(review))).toEqual({
      leftOut: [],
      result: review as never,
      type: "valid",
    });
  });

  it("reads a review inside a Markdown fence", () => {
    const text = `\`\`\`json\n${JSON.stringify(review)}\n\`\`\`\n`;
    expect(parseReviewResult(text).type).toBe("valid");
  });

  it("says why it refused a file that is not JSON", () => {
    expect(parseReviewResult("I found no problems.")).toEqual({
      reason: "The result file is not JSON.",
      type: "invalid",
    });
  });

  it("names the field that is wrong", () => {
    expect(reasonOf({ ...review, lane: "medium" })).toStartWith("lane: ");
    expect(
      reasonOf({ ...review, findings: [{ ...finding, line: 0 }] }),
    ).toStartWith("findings.0.line: ");
  });

  it.each([
    "/etc/passwd",
    "../other/file.ts",
    "src/../../file.ts",
    "..\\other\\file.ts",
    "C:/other/file.ts",
  ])("refuses %s, a path outside the repository", (file) => {
    expect(reasonOf({ ...review, findings: [{ ...finding, file }] })).toBe(
      "findings.0.file: must be a path inside the repository",
    );
  });

  it("reads people and teams as owners, and nothing else", () => {
    const owned = { ...review, owners: ["@jperl", "acme/billing"] };
    expect(parseReviewResult(JSON.stringify(owned))).toMatchObject({
      result: { owners: ["jperl", "acme/billing"] },
    });
    expect(
      parseReviewResult(
        JSON.stringify({ ...review, owners: ["jperl\n@everyone"] }),
      ),
    ).toEqual({
      leftOut: ["owners.0: must be a GitHub login or team"],
      result: review as never,
      type: "valid",
    });
  });

  it("leaves out a detail with the wrong shape, and keeps the finding", () => {
    const edits = [{ endLine: 1, file: "../x", replacement: "", startLine: 1 }];
    for (const [detail, why] of [
      [
        { fix: { edits, kind: "edits", summary: "Cap it." } },
        "fix.edits.0.file",
      ],
      [{ fix: { kind: "question", summary: "Cap it?" } }, "fix.question"],
      [{ startLine: 21 }, "startLine: startLine must not be after line"],
      [{ seenHere: ["src/jobs/retry.ts:12"] }, "seenHere"],
    ] as const) {
      const text = JSON.stringify({
        ...review,
        findings: [{ ...finding, ...detail }],
      });
      const parsed = parseReviewResult(text);
      expect(parsed).toMatchObject({ result: review, type: "valid" });
      expect(parsed.type === "valid" && parsed.leftOut[0]).toContain(
        `findings.0.${why}`,
      );
    }
  });

  it("leaves out a wrong line that only shows once a wrong fix is gone", () => {
    const broken = { ...finding, fix: { kind: "?" }, startLine: 21 };
    const parsed = parseReviewResult(
      JSON.stringify({ ...review, findings: [broken] }),
    );
    expect(parsed).toMatchObject({ result: review, type: "valid" });
    expect(parsed.type === "valid" && parsed.leftOut).toHaveLength(2);
  });

  it("leaves out only the evidence with the wrong shape", () => {
    const row = { needsPerson: true, rule: "Billing", why: "A new price." };
    const { rule, why } = row;
    const evidence = [{ rule, why }, row, { ...row, line: 0, why: "" }, row];
    const parsed = parseReviewResult(JSON.stringify({ ...review, evidence }));
    expect(parsed).toMatchObject({
      result: { ...review, evidence: [row, row] },
      type: "valid",
    });
    expect(parsed.type === "valid" && parsed.leftOut[0]).toStartWith(
      "evidence.0.needsPerson: ",
    );
  });

  it("keeps the findings when a note about a dropped problem has the wrong shape", () => {
    const considered = [{ file: "a.ts", problem: "Two runs at once." }];
    const text = JSON.stringify({ ...review, considered });
    const parsed = parseReviewResult(text);
    expect(parsed).toMatchObject({ result: review, type: "valid" });
    expect(parsed.type === "valid" && parsed.leftOut[0]).toStartWith(
      "considered.0.preventedBy: ",
    );
  });

  it("still refuses it all when something it needs is wrong too", () => {
    const broken = { ...finding, fix: { kind: "?" }, title: "" };
    expect(reasonOf({ ...review, findings: [broken] })).toContain("findings.0");
  });

  it("refuses a version it does not know", () => {
    expect(reasonOf({ ...review, version: 2 })).toStartWith("version: ");
  });
});

describe("parseAnswerResult", () => {
  const edits = [{ endLine: 2, file: "a.ts", replacement: "x", startLine: 2 }];
  const parse = (answer: object) =>
    parseAnswerResult(
      JSON.stringify({
        answers: [{ id: "a1", note: "Done.", ...answer }],
        version: 1,
      }),
    ).type;

  it("takes edits with a fix, and with nothing else", () => {
    expect(parse({ action: "fix", edits })).toBe("valid");
    expect(parse({ action: "fix" })).toBe("invalid");
    expect(parse({ action: "fix", edits: [] })).toBe("invalid");
    for (const action of ["settle", "hold"]) {
      expect(parse({ action })).toBe("valid");
      expect(parse({ action, edits })).toBe("invalid");
    }
    expect(parse({ action: "approve" })).toBe("invalid");
  });
});

describe("parseLearnResult", () => {
  it("reads lessons, new ones and more evidence for a known one", () => {
    const lessons = [
      {
        check: "A failed call must not look like an empty result.",
        evidence: "jperl: this says 0 orders when the import never ran",
        source: "missed-by-review",
      },
      {
        check: "A failed call must not look like an empty result.",
        evidence: "The API was down and this says No results",
        lessonId: "a1b2",
        source: "defect-fixed-here",
      },
    ];
    const text = JSON.stringify({ lessons, version: 1 });
    expect(parseLearnResult(text)).toEqual({
      leftOut: [],
      result: { lessons, version: 1 } as never,
      type: "valid",
    });
  });
});
