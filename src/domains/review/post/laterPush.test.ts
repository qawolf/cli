import { describe, expect, it } from "bun:test";

import { makePullRequest } from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved } from "./results.testUtils.js";
import { checksOf, runPost, seen } from "./runPost.testUtils.js";

describe("a later push", () => {
  it("replies once, resolves the thread and passes", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult({ findings: [twiceSaved] }));
    const id =
      /finding ([0-9a-f]{12})/.exec(pull.threads[0]?.body ?? "")?.[1] ?? "";
    const settled = [
      { how: "fixed" as const, id, note: "There is now one result per run." },
    ];
    await runPost(pull, makeResult({ settled }));
    await runPost(pull, makeResult({ settled }));
    expect(pull.threads[0]?.isResolved).toBe(true);
    expect(pull.threads[0]?.replies.map(({ body }) => seen(body))).toEqual([
      "Fixed in 4e1c9d2. There is now one result per run.",
    ]);
    expect(seen(pull.comments[0]?.body)).toStartWith(
      "### ✅ Passed, no reviewer needed",
    );
    expect(checksOf(pull).map(({ conclusion }) => conclusion)).toEqual([
      "success",
    ]);
  });

  it("keeps a finding open when the agent calls it answered and nobody replied", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult({ findings: [twiceSaved] }));
    const id =
      /finding ([0-9a-f]{12})/.exec(pull.threads[0]?.body ?? "")?.[1] ?? "";
    const settled = [
      { how: "answered" as const, id, note: "The author agreed." },
    ];
    await runPost(pull, makeResult({ settled }));
    expect(checksOf(pull)[0]?.conclusion).toBe("failure");
    // On a public repository anyone can reply.
    pull.threads[0]?.replies.push({
      body: "It's fine.",
      id: 4,
      login: "stranger",
    });
    await runPost(pull, makeResult({ settled }));
    expect(checksOf(pull)[0]?.conclusion).toBe("failure");
    pull.threads[0]?.replies.push({
      body: "We want both.",
      id: 5,
      login: "casey",
    });
    await runPost(pull, makeResult({ settled }));
    expect(checksOf(pull)[0]?.conclusion).toBe("success");
  });

  it("comments again when a fixed problem comes back", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult({ findings: [twiceSaved] }));
    const id =
      /finding ([0-9a-f]{12})/.exec(pull.threads[0]?.body ?? "")?.[1] ?? "";
    await runPost(
      pull,
      makeResult({ settled: [{ how: "fixed", id, note: "Done." }] }),
    );
    await runPost(pull, makeResult({ findings: [twiceSaved] }));
    expect(pull.threads.map(({ isResolved }) => isResolved)).toEqual([
      true,
      false,
    ]);
    expect(checksOf(pull)[0]?.conclusion).toBe("failure");
  });

  it.each([
    ["blocking" as const, 2, "failure"],
    ["suggestion" as const, 1, "success"],
  ])(
    "when an answered %s finding comes back, there are %d comments and the check says %s",
    async (level, comments, conclusion) => {
      const pull = makePullRequest();
      const findings = [{ ...twiceSaved, level }];
      await runPost(pull, makeResult({ findings }));
      const id =
        /finding ([0-9a-f]{12})/.exec(pull.threads[0]?.body ?? "")?.[1] ?? "";
      const reply = { body: "Nothing calls this.", id: 4, login: "casey" };
      pull.threads[0]?.replies.push(reply);
      const settled = [{ how: "answered" as const, id, note: "Agreed." }];
      await runPost(pull, makeResult({ settled }));
      const answered = pull.comments[0]?.body ?? "";
      await runPost(pull, makeResult({ findings }));
      expect(pull.threads).toHaveLength(comments);
      expect(checksOf(pull)[0]?.conclusion).toBe(conclusion);

      const [summary] = pull.comments;
      if (summary) summary.body = answered;
      await runPost(pull, makeResult({ findings }));
      expect(pull.threads).toHaveLength(comments);
      expect(checksOf(pull)[0]?.conclusion).toBe(conclusion);
    },
  );

  it("still says what needs an answer, and why, when the next run doesn't repeat it", async () => {
    const pull = makePullRequest();
    const question = {
      ...twiceSaved,
      file: "src/other.ts",
      fix: {
        kind: "question" as const,
        question: "Keep the first or the last?",
      },
    };
    await runPost(pull, makeResult({ findings: [question] }));
    const [first] = pull.comments;
    expect(first?.body).toContain("**needs your answer**");
    const why = twiceSaved.why.split(" ").slice(0, 4).join(" ");
    await runPost(pull, makeResult());
    expect(seen(pull.comments[0]?.body)).toContain(why);
    expect(pull.comments[0]?.body).toContain("**needs your answer**");
  });
});
