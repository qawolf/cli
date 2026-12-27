import { describe, expect, it } from "bun:test";

import { readStateBlock } from "~/core/review/state.js";

import { makePullRequest } from "./pullRequest.testUtils.js";
import {
  makeResult,
  slowResult as slow,
  twiceSaved,
} from "./results.testUtils.js";
import { runPost, seen } from "./runPost.testUtils.js";

const makeNotified = (section: string) => {
  const pull = makePullRequest();
  pull.skill = `# Code review\n\n## Notify\n\n${section}\n`;
  return pull;
};
const bodyOf = (pull: ReturnType<typeof makePullRequest>) =>
  pull.comments[0]?.body ?? "";

describe("who a review tells", () => {
  it("mentions them in the summary of a Fast pull request, which still passes", async () => {
    const pull = makeNotified(
      "- `/src/`: @acme/runs. Look at the retry.\n- `/docs/`: @riley",
    );
    await runPost(pull, makeResult());
    expect(seen(bodyOf(pull))).toBe(`### ✅ Passed, no reviewer needed

No bugs found in 1 changed file.

**Fast:** it only changes a message.

**For your information:** @acme/runs (\`/src/\`: Look at the retry).

<sub>Reviewed 4e1c9d2.</sub>`);
    expect(bodyOf(pull)).toContain("@acme/runs (");
    expect(pull.requested).toEqual([]);
  });

  it("keeps the mention in every stage, because GitHub tells them again when it comes back", async () => {
    const pull = makeNotified("- `/src/`: @riley");
    await runPost(pull, makeResult({ findings: [twiceSaved] }), { fix: false });
    const bodies = [bodyOf(pull)];
    const id = readStateBlock(bodyOf(pull))?.findings[0]?.id ?? "";
    pull.head = "7c0de11".padEnd(40, "0");
    for (const result of [
      { settled: [], version: 1 },
      {
        settled: [{ how: "fixed", id, note: "It saves one now." }],
        version: 1,
      },
      makeResult(),
    ]) {
      await runPost(pull, JSON.stringify(result), {
        fix: false,
        reviewed: pull.head,
      });
      bodies.push(bodyOf(pull));
    }
    expect(bodies.map((body) => seen(body).split("\n")[0])).toEqual([
      "### ❌ 1 blocking finding",
      "### ❌ 1 blocking finding",
      "### ⏳ Reviewing",
      "### ✅ Passed, no reviewer needed",
    ]);
    await runPost(pull, undefined, { reviewed: pull.head });
    bodies.push(bodyOf(pull));
    expect(seen(bodyOf(pull))).toStartWith("### ⚠️ Not reviewed");
    expect(
      bodies.filter((body) => body.includes("@riley (`/src/`)")),
    ).toHaveLength(5);
  });

  it("leaves out the reviewer, whom the summary names already", async () => {
    const pull = makeNotified("- `/src/`: @Runs-Owner, @riley");
    pull.codeowners = "* @runs-owner";
    await runPost(pull, slow);
    expect(bodyOf(pull)).toContain(
      "**For your information:** @riley (`/src/`)",
    );
    expect(pull.requested).toEqual(["runs-owner"]);
  });

  it("tells whoever owns the folder that a file moved out of", async () => {
    const pull = makeNotified("- `/db/`: @riley");
    pull.files = [
      {
        filename: "src/schema.sql",
        previous_filename: "db/schema.sql",
        status: "renamed",
      },
    ];
    await runPost(pull, makeResult());
    expect(bodyOf(pull)).toContain("@riley (`/db/`)");
  });

  it("logs a line that names no path or nobody", async () => {
    const pull = makeNotified("- /db/: @riley");
    const { answer, log } = await runPost(pull, makeResult());
    expect(answer).toBeUndefined();
    expect(log).toContain("so it tells nobody: /db/: @riley");
  });
});
