import { describe, expect, it } from "bun:test";

import {
  emptyReviewState,
  readStateBlock,
  renderStateBlock,
  replaceStateBlock,
} from "./state.js";

const state = {
  ...emptyReviewState,
  findings: [
    {
      commentId: 42,
      file: "src/a.ts",
      id: "f1",
      level: "blocking",
      line: 3,
      status: "open",
      title: "Don't end the comment early --> <script>",
    },
  ],
  lane: "slow",
  reviewedCommit: "a41c9e2",
} as const;

describe("the state block", () => {
  it("reads back what it wrote, from the end of a comment", () => {
    const comment = `## ✅ Passed\n\nText\n\n${renderStateBlock({ ...state, findings: [...state.findings] })}`;
    expect(readStateBlock(comment)).toEqual({
      ...state,
      findings: [...state.findings],
    });
  });

  it("can't be ended early by text inside it", () => {
    const block = renderStateBlock({ ...state, findings: [...state.findings] });
    expect(block.indexOf("-->")).toBe(block.length - 3);
    expect(block).not.toContain("<script>");
  });

  it("reads the last block, so quoted text before it can't replace it", () => {
    const quoted = renderStateBlock({ ...emptyReviewState, fixPasses: 9 });
    const real = renderStateBlock({ ...emptyReviewState, fixPasses: 1 });
    expect(readStateBlock(`${quoted}\n${real}`)?.fixPasses).toBe(1);
  });

  it.each([
    ["no block", "Nothing here"],
    ["a cut block", "<!-- qawolf-code-review-state {"],
    ["broken JSON", "<!-- qawolf-code-review-state {oops} -->"],
    ["another shape", '<!-- qawolf-code-review-state {"version":7} -->'],
  ])("reads %s as no state", (_name, comment) => {
    expect(readStateBlock(comment)).toBeUndefined();
  });

  it("still reads a block from before it kept the verdict and the last fix", () => {
    const old =
      '{"findings":[],"fixPasses":1,"lane":"fast","lessons":[],"reviewedCommit":"a41c9e2","version":1}';
    expect(
      readStateBlock(`<!-- qawolf-code-review-state ${old} -->`),
    ).toMatchObject({ fixPasses: 1, lane: "fast" });
  });

  it("is replaced without a change to the rest of the comment", () => {
    const before = renderStateBlock({ ...emptyReviewState, fixPasses: 1 });
    const after = { ...emptyReviewState, fixPasses: 2 };
    expect(replaceStateBlock(`## $& \n\n${before}\r\n end`, after)).toBe(
      `## $& \n\n${renderStateBlock(after)}\r\n end`,
    );
  });

  it("is added to a comment that has none", () => {
    const comment = replaceStateBlock("## Passed", emptyReviewState);
    expect(comment).toStartWith("## Passed\n\n");
    expect(readStateBlock(comment)).toEqual(emptyReviewState);
  });
});
