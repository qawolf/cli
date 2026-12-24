import { afterEach, describe, expect, it } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { reviewSkillPath, reviewWorkflowPath } from "~/core/review/names.js";

import {
  init,
  onBranch,
  refusal,
  removeScratches,
  said,
  scratch,
} from "./scenario.testUtils.js";

afterEach(removeScratches);

describe("handleReviewInit, leaving things alone and saying why", () => {
  it("never touches a skill the team already has", async () => {
    const repository = await scratch({ [reviewSkillPath]: "our rules\n" });
    await init(repository);
    expect(await onBranch(repository, reviewSkillPath)).toBe("our rules");
    expect(repository.github.created[0]?.body).toContain("wasn't touched");
  });

  it("keeps a workflow the person edited", async () => {
    const repository = await scratch();
    await init(repository, { pr: false });
    const path = join(repository.root, reviewWorkflowPath);
    const edited = (await readFile(path, "utf8")).replace(
      "timeout-minutes: 30",
      "timeout-minutes: 60",
    );
    await repository.write(reviewWorkflowPath, edited);

    expect(await init(repository, { pr: false })).toBeUndefined();

    expect(await readFile(path, "utf8")).toBe(edited);
    expect(said(repository)).toContain("has your edits");

    await init(repository, { agent: "claude", pr: false });
    expect(await readFile(path, "utf8")).toBe(edited);
    expect(
      await readFile(join(repository.root, reviewSkillPath), "utf8"),
    ).toContain('agent: "claude"');
  });

  it.each([
    ["the workflow doesn't read the skill's settings", "", undefined],
    ["the skill has no place for them", "# mine\n", "our rules\n"],
  ])("applies no settings when %s", async (_, added, skill) => {
    const repository = await scratch();
    await init(repository, { pr: false });
    const path = join(repository.root, reviewWorkflowPath);
    const written = await readFile(path, "utf8");
    await repository.write(
      reviewWorkflowPath,
      added
        ? `${written}${added}`
        : written.replaceAll("steps.prepare.outputs.agent", "vars.AGENT"),
    );
    if (skill) await repository.write(reviewSkillPath, skill);
    expect(
      await refusal(init(repository, { agent: "claude", pr: false })),
    ).toContain("weren't applied");
  });

  it("switches no agent in a workflow that runs the team's own", async () => {
    const repository = await scratch();
    await init(repository, { agent: "custom", pr: false });
    const path = join(repository.root, reviewWorkflowPath);
    const edited = (await readFile(path, "utf8")).replace("exit 1", "ours");
    await repository.write(reviewWorkflowPath, edited);
    expect(
      await refusal(init(repository, { agent: "codex", pr: false })),
    ).toContain("weren't applied");
  });

  it("refuses to replace a workflow it didn't write", async () => {
    const repository = await scratch({
      [reviewWorkflowPath]: "name: ours\non: push\n",
    });
    expect(await refusal(init(repository))).toContain("didn't write");
    expect(repository.github.created).toEqual([]);
  });

  it("pushes the branch and prints the link when gh is signed out", async () => {
    const repository = await scratch();
    repository.github.isSignedOut = true;
    await init(repository);
    expect(said(repository)).toContain(
      "https://github.com/acme/widgets/compare/main...qawolf/code-review-setup?",
    );
    expect(await onBranch(repository, reviewWorkflowPath)).toContain("Codex");
  });

  it("says when the push fails, and still cleans up", async () => {
    const repository = await scratch();
    await repository.git(
      "config",
      "remote.origin.pushurl",
      join(repository.temp, "nowhere"),
    );
    expect(await refusal(init(repository))).toContain("Couldn't push");
    expect(await readdir(repository.temp)).toEqual([]);
    expect(await repository.git("worktree", "list")).not.toContain(
      "qawolf-review-init",
    );
  });

  it("says plainly when there is no GitHub remote", async () => {
    const repository = await scratch();
    await repository.git(
      "remote",
      "set-url",
      "origin",
      "https://gitlab.com/a/b",
    );
    expect(await refusal(init(repository))).toContain("No remote");
  });

  it("refuses an agent or a model it can't use", async () => {
    const repository = await scratch();
    expect(await refusal(init(repository, { agent: "gemini" }))).toContain(
      "codex, claude, cursor, custom",
    );
    expect(await refusal(init(repository, { model: "gpt:" }))).toBeDefined();
    expect(repository.github.created).toEqual([]);
  });

  it.each(["/opt/agents", "D:/opt/agents"])(
    "writes the skill nowhere else when its folder is a link to %s",
    async (outside) => {
      const repository = await scratch();
      await repository.write("target.txt", outside);
      const target = await repository.git("hash-object", "-w", "target.txt");
      const link = `120000,${target},.agents`;
      await repository.git("update-index", "--add", "--cacheinfo", link);
      await repository.git("commit", "-qm", "link");
      await repository.git("push", "-q", "origin", "main");
      expect(await refusal(init(repository))).toBeDefined();
      expect(repository.github.created).toEqual([]);
    },
  );
});
