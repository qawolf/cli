import { afterEach, describe, expect, it } from "bun:test";

import { findingMarkerOf } from "~/core/review/render/markers.js";
import type { FindingState } from "~/core/review/state.js";
import { makeTmpDirTracker } from "~/shell/tmpDir.testUtils.js";

import { makeReviewedPullRequest, threadsWith } from "./push.testUtils.js";

const tmp = makeTmpDirTracker("qawolf-settled-findings-");
afterEach(() => tmp.cleanup());

const finding = (
  commentId: number,
  status: FindingState["status"],
  title: string,
): FindingState => ({
  commentId,
  file: "src/a.ts",
  id: `0123456789${commentId}`,
  level: "suggestion",
  line: 2,
  status,
  title,
});
const comment = (id: number, login: string, body: string) => ({
  author: { __typename: login === "qa-wolf" ? "Bot" : "User", login },
  body,
  createdAt: "2026-12-22T00:00:00Z",
  fullDatabaseId: String(id),
});
const thread = (id: number, words: string, reply: string) => ({
  comments: {
    nodes: [
      comment(id, "qa-wolf", `${findingMarkerOf(String(id))}\n${words}`),
      comment(id + 100, "sam", reply),
    ],
  },
  id: `T${id}`,
  isResolved: true,
  line: 2,
  path: "src/a.ts",
});

const findings = [
  finding(10, "answered", "Retries copy every input"),
  finding(11, "fixed", "The import skips the index"),
  finding(12, "open", "Orders vanish"),
];
const threads = threadsWith([
  thread(10, "Each retry holds a full copy.", "Each copy is a few KB."),
  thread(11, "It names a private file.", "a".repeat(40)),
  thread(12, "They do.", "Looking into it."),
]);

describe("what a repeat review is told about earlier findings", () => {
  it.each([
    ["a second look", {}],
    ["a full review", { reviewedCommit: "b".repeat(40) }],
  ])(
    "gives %s the settled ones with their reasons, apart from the open one",
    async (_, before) => {
      const { repository, reviewPush } = await makeReviewedPullRequest(
        await tmp.makeTmpDir(),
      );
      await repository.commit({ "src/a.ts": "one\n2\n3\n" });
      const { prompt, read } = await reviewPush({
        state: { ...before, findings },
        threads,
      });
      expect(prompt).toContain("settled-findings.json");
      const settled = await read("settled-findings.json");
      expect(settled).toContain("Each retry holds a full copy.");
      expect(settled).toContain("Each copy is a few KB.");
      expect(settled).toContain("The import skips the index");
      expect(settled).not.toContain("Orders vanish");
      const open = await read("open-findings.json");
      expect(open).toContain("Orders vanish");
      expect(open).toContain("They do.");
      expect(open).toContain("Looking into it.");
      expect(open).not.toContain("Retries copy every input");
    },
  );
});
