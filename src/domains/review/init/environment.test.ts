import { afterEach, describe, expect, it, mock } from "bun:test";

import { reviewSkillPath, reviewWorkflowPath } from "~/core/review/names.js";

import {
  init,
  merge,
  onBranch,
  refusal,
  removeScratches,
  said,
  scratch,
} from "./scenario.testUtils.js";

afterEach(removeScratches);

describe("handleReviewInit, with the key in a GitHub environment", () => {
  it("asks for the environment and for the key in it", async () => {
    const repository = await scratch();
    await init(repository, { environment: "code-review" });
    const workflow = await onBranch(repository, reviewWorkflowPath);
    expect(workflow).toContain(
      "    environment:\n      name: code-review\n      deployment: false\n",
    );
    const body = repository.github.created[0]?.body;
    expect(body).toContain("Make the environment `code-review`");
    expect(body).toContain(
      "gh secret set OPENAI_API_KEY --repo acme/widgets --env code-review",
    );
  });

  it("asks for neither when both are there, and keeps it on the next run", async () => {
    const repository = await scratch();
    repository.github.environments = { "code-review": ["OPENAI_API_KEY"] };
    await init(repository, { environment: "code-review" });
    const body = repository.github.created[0]?.body;
    expect(body).not.toContain("Make the environment");
    expect(body).not.toContain("gh secret set OPENAI_API_KEY");
    await merge(repository);
    await init(repository);
    expect(said(repository)).toContain("Everything is in place");
  });

  it("still asks for the key in it when the repository has one", async () => {
    const repository = await scratch();
    repository.github.secrets = ["OPENAI_API_KEY"];
    repository.github.environments = { "code-review": [] };
    await init(repository, { environment: "code-review" });
    expect(repository.github.created[0]?.body).toContain(
      "gh secret set OPENAI_API_KEY --repo acme/widgets --env code-review",
    );
  });

  it("opens an environment that no branch can use yet, and changes nothing else in it", async () => {
    const repository = await scratch();
    repository.github.environments = { "code-review": ["OPENAI_API_KEY"] };
    repository.github.closedToAll = ["code-review"];
    repository.ctx.ui.confirm = mock(() =>
      Promise.resolve({ ok: true, value: true } as const),
    );
    await init(repository, { environment: "code-review", finish: true });
    expect(repository.github.changed[0]).toEqual({
      input: '{"name":"main","type":"branch"}',
      line: "gh api -X POST repos/acme/widgets/environments/code-review/deployment-branch-policies --input -",
    });
  });
});

describe("handleReviewInit, with a reasoning level", () => {
  it("writes it to the new skill, and changes only it later", async () => {
    const repository = await scratch();
    await init(repository, { reasoning: "medium" });
    const skill = await onBranch(repository, reviewSkillPath);
    expect(skill).toContain('  reasoning: "medium"\n');
    await init(repository, { reasoning: "high" });
    expect(await onBranch(repository, reviewSkillPath)).toBe(
      skill.replace('"medium"', '"high"'),
    );
  });

  it.each([
    [{ reasoning: "very high" }, "reasoning level"],
    [{ agent: "cursor", reasoning: "high" }, "Cursor has no reasoning"],
    [{ environment: "code review" }, "environment's name"],
  ])("refuses %j and writes nothing", async (options, why) => {
    const repository = await scratch();
    expect(await refusal(init(repository, options))).toContain(why);
    expect(repository.github.created).toEqual([]);
  });
});
