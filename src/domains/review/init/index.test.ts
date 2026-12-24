import { afterEach, describe, expect, it } from "bun:test";
import { readdir } from "node:fs/promises";

import { reviewSkillPath, reviewWorkflowPath } from "~/core/review/names.js";

import { handleReviewInit } from "./index.js";
import {
  checkout,
  init,
  merge,
  onBranch,
  removeScratches,
  said,
  scratch,
} from "./scenario.testUtils.js";

afterEach(removeScratches);

describe("handleReviewInit, opening the pull request", () => {
  it("opens one pull request and leaves the person's checkout as it was", async () => {
    const repository = await scratch();
    await repository.write("src/billing/charge.ts", "half done\n");
    await repository.write("staged.txt", "staged\n");
    await repository.git("add", "staged.txt");
    const before = await checkout(repository);

    expect(await init(repository)).toBeUndefined();

    expect(await checkout(repository)).toEqual(before);
    expect(await readdir(repository.temp)).toEqual([]);
    expect(repository.github.created).toHaveLength(1);
    expect(repository.github.created[0]?.body).toContain("Codex");
    expect(await onBranch(repository, reviewSkillPath)).toContain(
      "`src/billing/`: payments and billing.",
    );
    expect(await onBranch(repository, reviewWorkflowPath)).toContain(
      "@qawolf/cli@2.30.0",
    );
  });

  it("opens nothing new on a second run", async () => {
    const repository = await scratch();
    await init(repository);
    await init(repository);
    expect(repository.github.created).toHaveLength(1);
    expect(said(repository)).toContain("already open and up to date");

    await merge(repository);
    await init(repository);
    expect(repository.github.created).toHaveLength(1);
    expect(said(repository)).toContain("Everything is in place");
  });

  it("still says what the skill holds when gh only signs in for a second run", async () => {
    const repository = await scratch();
    repository.github.isSignedOut = true;
    await init(repository);
    repository.github.isSignedOut = false;
    await init(repository);
    expect(repository.github.created).toHaveLength(1);
    expect(repository.github.created[0]?.body).toContain("`src/billing/`");
    expect(repository.github.created[0]?.body).not.toContain("Yours");
  });

  it("switches the agent in the team's skill, and asks only for that agent's key", async () => {
    const repository = await scratch();
    await init(repository);
    await merge(repository);
    repository.github.pullRequests = [{ state: "MERGED", url: "u" }];

    await init(repository, { agent: "claude" });

    const skill = await onBranch(
      repository,
      reviewSkillPath,
      "qawolf/code-review-setup-2",
    );
    expect(skill).toContain('agent: "claude"');
    expect(skill).toContain('model: "sonnet"');
    const body = repository.github.created[1]?.body;
    expect(body).toContain("gh secret set ANTHROPIC_API_KEY");
    expect(body).not.toContain("gh secret set OPENAI_API_KEY");
    expect(body).toContain("Only its agent, model and reasoning changed.");
  });

  it("says what the team's own skill already wants comments on", async () => {
    const skill = '---\nname: code-review\nmetadata:\n  comments: "all"\n---\n';
    const repository = await scratch({ [reviewSkillPath]: skill });
    await init(repository);
    expect(repository.github.created[0]?.body).toContain(
      "| Comments | Real bugs and nitpicks |",
    );
  });

  it.each([
    ["../../../docs/review.md", "docs/review.md"],
    ["../../../rules/review.md", "docs/review.md"],
    ["../../../web/../docs/review.md", "teams/docs/review.md"],
    ["../../../dots/review.md", "..docs/review.md"],
  ])(
    "reads and updates the file that a skill linked to %s ends at",
    async (linkedTo, realPath) => {
      const skill =
        '---\nname: code-review\nmetadata:\n  agent: "codex"\n  auto-fix: "off"\n---\n';
      const repository = await scratch({ [realPath]: skill });
      const links = {
        [reviewSkillPath]: linkedTo,
        dots: "..docs",
        rules: "docs",
        web: "teams/web",
      };
      for (const [path, to] of Object.entries(links)) {
        await repository.write("target.txt", to);
        const target = await repository.git("hash-object", "-w", "target.txt");
        const link = `120000,${target},${path}`;
        await repository.git("update-index", "--add", "--cacheinfo", link);
      }
      await repository.git("commit", "-qm", "links");
      await repository.git("push", "-q", "origin", "main");

      await init(repository, { agent: "claude" });

      expect(repository.github.created[0]?.body).toContain(
        "| Fixes | Only when someone asks |",
      );
      expect(await onBranch(repository, realPath)).toContain('agent: "claude"');
      expect(await onBranch(repository, reviewSkillPath)).toBe(linkedTo);
    },
  );

  it("starts a new branch once the earlier pull request is merged", async () => {
    const repository = await scratch();
    await init(repository);
    await merge(repository);
    repository.github.pullRequests = [{ state: "MERGED", url: "u" }];
    const newer = { ...repository.deps, cliVersion: "2.31.0" };

    await handleReviewInit(repository.ctx, { pr: true }, newer);

    expect(
      await onBranch(
        repository,
        reviewWorkflowPath,
        "qawolf/code-review-setup-2",
      ),
    ).toContain("@qawolf/cli@2.31.0");
  });
});
