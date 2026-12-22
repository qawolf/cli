import { describe, expect, it } from "bun:test";

import { makePullRequest } from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved, weakTest } from "./results.testUtils.js";
import { checksOf, runPost, seen } from "./runPost.testUtils.js";

const findings = [twiceSaved, weakTest];

describe("the first review, with something blocking", () => {
  it("comments on the lines, fails the check and approves nothing", async () => {
    const pull = makePullRequest();
    const { answer } = await runPost(pull, makeResult({ findings }));

    expect(answer).toBeUndefined();
    expect(
      pull.threads.map(({ body, line }) => `${line}\n${seen(body)}`),
    ).toEqual([
      `39
**Blocking: a retried run saves the same result twice**

If a worker restarts right after saving, the step runs again.

<details>
<summary>Step by step</summary>

1. A flow fails.
2. The worker restarts.

</details>

To fix it: Save one result per run and flow.`,
      `40
**Suggestion: this test passes even if the result is saved twice**

It checks that something was saved, not that only one result was.

\`\`\`suggestion
expect(results).toHaveLength(1);
\`\`\``,
    ]);
    const [blocking] = pull.threads;
    expect(pull.comments).toHaveLength(1);
    expect(pull.comments[0]?.login).toBe("qa-wolf[bot]");
    expect(seen(pull.comments[0]?.body)).toBe(`### ❌ 1 blocking finding

- [A retried run saves the same result twice](https://github.com/acme/shop/pull/12#discussion_r${blocking?.id})

- [ ]  Fix the suggestion

**Fast:** no reviewer needed once this is fixed.

<sub>Reviewed 4e1c9d2. Reply to a finding to answer or disagree.</sub>`);
    expect(checksOf(pull)).toEqual([
      {
        app: "qa-wolf",
        commit: "4e1c9d2",
        conclusion: "failure",
        title: "1 blocking finding",
      },
    ]);
    expect(pull.reviews.map(({ body, state }) => [body, state])).toEqual([
      ["", "COMMENTED"],
    ]);
    expect(pull.labels).toEqual(["fast lane"]);
  });

  it("posts nothing new when the same run starts again", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult({ findings }));
    const { answer, writes } = await runPost(pull, makeResult({ findings }));
    expect(answer).toBeUndefined();
    expect(
      writes.map(({ method, path }) => `${method} ${path.split("/")[4]}`),
    ).toEqual(["PATCH check-runs"]);
    expect(pull.checks).toHaveLength(1);
  });

  it("finds its comments again when the summary was lost", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult({ findings }));
    pull.comments = [];
    await runPost(pull, makeResult());
    expect(pull.threads).toHaveLength(2);
    expect(seen(pull.comments[0]?.body)).toStartWith(
      "### ❌ 1 blocking finding\n\n- [A retried run saves the same result twice]",
    );
    expect(pull.reviews.some(({ state }) => state === "APPROVED")).toBe(false);
  });

  it("keeps the other comments when GitHub refuses one line", async () => {
    const pull = makePullRequest();
    pull.refusedLines = [39];
    const { answer } = await runPost(pull, makeResult({ findings }));
    expect(answer).toBeUndefined();
    expect(pull.threads.map(({ line }) => line)).toEqual([40]);
    expect(seen(pull.comments[0]?.body)).toContain(
      "- [A retried run saves the same result twice](https://github.com/acme/shop/blob/4e1c9d2000000000000000000000000000000000/src/results.ts#L39): If a worker restarts right after saving, the step runs again.",
    );
    expect(checksOf(pull)[0]?.conclusion).toBe("failure");
  });

  it("puts a finding outside the diff in the summary", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult({ findings: [{ ...weakTest, line: 7 }] }));
    expect(pull.threads).toEqual([]);
    expect(seen(pull.comments[0]?.body)).toContain(
      "#L7): It checks that something was saved, not that only one result was. (suggestion)",
    );
  });
});
