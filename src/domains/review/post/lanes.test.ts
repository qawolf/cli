import { describe, expect, it } from "bun:test";

import { makePullRequest } from "./pullRequest.testUtils.js";
import {
  makeResult,
  slowResult as slow,
  twiceSaved,
} from "./results.testUtils.js";
import { checksOf, runPost, seen } from "./runPost.testUtils.js";

const approvals = ({ reviews }: ReturnType<typeof makePullRequest>) =>
  reviews
    .filter(({ body }) => body.includes("approval"))
    .map(({ state }) => state);

describe("a clean Fast review", () => {
  it("approves the commit once", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    await runPost(pull, makeResult());
    expect(approvals(pull)).toEqual(["APPROVED"]);
    expect(pull.requested).toEqual([]);
    expect(seen(pull.comments[0]?.body)).toBe(`### ✅ Passed, no reviewer needed

No bugs found in 1 changed file.

**Fast:** it only changes a message.

<sub>Reviewed 4e1c9d2.</sub>`);
  });

  it("approves as github-actions and posts the rest as the app, when GitHub doesn't count the app's approval", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    expect(pull.reviews.map(({ login, state }) => [login, state])).toEqual([
      ["github-actions[bot]", "APPROVED"],
    ]);
    expect(pull.comments[0]?.login).toBe("qa-wolf[bot]");
    expect(checksOf(pull)[0]?.app).toBe("qa-wolf");
  });

  it("approves nothing with --no-approve", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult(), { approve: false });
    expect(approvals(pull)).toEqual([]);
    expect(checksOf(pull)[0]).toMatchObject({
      conclusion: "success",
      title: "Passed",
    });
    expect(seen(pull.comments[0]?.body)).not.toContain("no reviewer needed");
  });

  it("still passes when GitHub refuses the approval, and says a person has to", async () => {
    const pull = makePullRequest();
    pull.refusesApprovalBy = ["github-actions[bot]"];
    const { answer, log } = await runPost(pull, makeResult(), {
      withApp: false,
    });
    expect(answer).toBeUndefined();
    expect(checksOf(pull)).toEqual([
      {
        app: "github-actions",
        commit: "4e1c9d2",
        conclusion: "success",
        title: "Passed, a person has to approve",
      },
    ]);
    expect(seen(pull.comments[0]?.body)).toContain(
      "**Fast:** it only changes a message. GitHub didn’t let this review approve it, so a person has to.",
    );
    expect(log).toContain(
      "Posting as github-actions. Neither the QA Wolf app nor the QA Wolf Code app is installed on this repository.",
    );
  });
});

describe("a Slow review", () => {
  it("asks the owner once, with what they need to know", async () => {
    const pull = makePullRequest();
    pull.codeowners = "* @casey\n/src/ @casey @runs-owner";
    await runPost(pull, slow);
    await runPost(pull, slow);
    expect(pull.requested).toEqual(["runs-owner"]);
    expect(approvals(pull)).toEqual([]);
    expect(pull.labels).toEqual(["slow lane"]);
    expect(checksOf(pull)[0]?.conclusion).toBe("success");
    expect(
      seen(pull.comments[0]?.body).replace(/diff-[0-9a-f]{64}/, "diff-HASH"),
    ).toBe(`### 👀 Waiting on @runs-owner

No bugs found in 1 changed file.

**Slow:** it changes how results are saved. If it’s wrong, a run that passed could show as failed.

They own this code in CODEOWNERS.

<details>
<summary>Where to look</summary>

| Where | Why |
| --- | --- |
| [results.ts:39](https://github.com/acme/shop/pull/12/files#diff-HASHR39) | Saves one result per flow. |

</details>

<sub>Reviewed 4e1c9d2.</sub>`);
  });

  it("asks nobody while something is blocking", async () => {
    const pull = makePullRequest();
    pull.codeowners = "* @runs-owner";
    await runPost(pull, { ...slow, findings: [twiceSaved] });
    expect(pull.requested).toEqual([]);
    expect(seen(pull.comments[0]?.body)).toContain(
      "**Slow:** it changes how results are saved, so @runs-owner reviews it once this is fixed.",
    );
    expect(pull.comments[0]?.body).not.toContain("@runs-owner");
  });

  it("takes back the approval an earlier Fast review gave", async () => {
    const pull = makePullRequest();
    pull.codeowners = "* @runs-owner";
    await runPost(pull, makeResult());
    pull.reviews.push({
      body: "deps",
      commit: pull.head,
      id: 9,
      login: "github-actions[bot]",
      state: "APPROVED",
    });
    await runPost(pull, slow);
    expect(approvals(pull)).toEqual(["DISMISSED"]);
    // Another workflow's approval isn't ours to take back.
    expect(pull.reviews.at(-1)?.state).toBe("APPROVED");
    expect(pull.labels).toEqual(["slow lane"]);
  });

  it("is Slow for a workflow moved somewhere else, whatever the agent says", async () => {
    const pull = makePullRequest();
    pull.files = [
      {
        filename: "old.yml",
        previous_filename: ".github/workflows/ci.yml",
        status: "renamed",
      },
    ];
    await runPost(pull, makeResult());
    expect(pull.labels).toEqual(["slow lane"]);
    expect(approvals(pull)).toEqual([]);
  });

  it("is Slow for the files the team's skill lists, whatever the agent says", async () => {
    const pull = makePullRequest();
    pull.skill = `---
name: code-review
metadata:
  always-slow: "/src/results.ts"
---`;
    await runPost(pull, makeResult());
    expect(pull.labels).toEqual(["slow lane"]);
    expect(pull.reviews).toEqual([]);
    expect(seen(pull.comments[0]?.body)).toContain(
      "Your review skill always puts `/src/results.ts` here.",
    );
  });

  it.each([
    "src/results.ts",
    ".agents/ours/code-review/SKILL.md",
    ".agents/skills/code-review",
  ])("is Slow for %s when the team links its skill folder", async (path) => {
    const pull = makePullRequest();
    pull.tree = {
      ".agents/ours/code-review/SKILL.md": `---
metadata:
  always-slow: "/src/results.ts"
---`,
      ".agents/skills/code-review": { link: "../ours/code-review/" },
    };
    pull.files = [{ filename: path, status: "modified" }];
    await runPost(pull, makeResult());
    expect(pull.labels).toEqual(["slow lane"]);
    expect(approvals(pull)).toEqual([]);
  });

  it("is Slow for a skill that is a link to a file at the top", async () => {
    const pull = makePullRequest();
    pull.tree = {
      ".agents/skills/code-review/SKILL.md": { link: "../../../REVIEW.md" },
      "REVIEW.md": "# Rules",
    };
    pull.files = [{ filename: "REVIEW.md", status: "modified" }];
    await runPost(pull, makeResult());
    expect(pull.labels).toEqual(["slow lane"]);
  });
});
