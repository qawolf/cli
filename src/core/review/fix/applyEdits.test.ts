import { describe, expect, it } from "bun:test";

import { applyEdits } from "./applyEdits.js";

const content = "one\ntwo\nthree\nfour\n";

function contentAfter(
  edits: Parameters<typeof applyEdits>[0]["edits"],
  before = content,
): string {
  const edited = applyEdits({ content: before, edits });
  return edited.type === "edited"
    ? edited.content
    : `refused: ${edited.reason}`;
}

describe("applyEdits", () => {
  it("replaces, grows and removes lines, using the numbers of the original file", () => {
    expect(
      contentAfter([
        { endLine: 1, replacement: "ONE\nand a half", startLine: 1 },
        { endLine: 3, replacement: "", startLine: 2 },
        { endLine: 4, replacement: "FOUR\n", startLine: 4 },
      ]),
    ).toBe("ONE\nand a half\nFOUR\n");
  });

  it("keeps Windows line endings and a missing final newline", () => {
    expect(
      contentAfter(
        [{ endLine: 2, replacement: "b\nc", startLine: 2 }],
        "a\r\nx\r\nd",
      ),
    ).toBe("a\r\nb\r\nc\r\nd");
  });

  it("refuses everything when two edits overlap", () => {
    expect(
      contentAfter([
        { endLine: 2, replacement: "x", startLine: 1 },
        { endLine: 3, replacement: "y", startLine: 2 },
      ]),
    ).toBe("refused: Two edits overlap.");
  });

  it("refuses a line the file doesn't have", () => {
    expect(contentAfter([{ endLine: 5, replacement: "x", startLine: 5 }])).toBe(
      "refused: An edit is past the end of the file, line 4.",
    );
  });

  it("refuses an edit that changes nothing", () => {
    expect(
      contentAfter([{ endLine: 1, replacement: "one", startLine: 1 }]),
    ).toBe("refused: The edits change nothing.");
  });
});
