import { describe, expect, it } from "bun:test";

import { agentFacts, reviewAgents, type ReviewAgent } from "./agents.js";
import { renderReviewWorkflow } from "./renderReviewWorkflow.js";

type Step = {
  id?: string;
  if?: string;
  uses?: string;
  run?: string;
  env?: Record<string, string>;
  with?: Record<string, unknown>;
};
type Job = {
  if: string;
  needs?: string | string[];
  outputs: Record<string, string>;
  permissions: Record<string, string>;
  steps: Step[];
};
type Workflow = {
  permissions: Record<string, string>;
  on: Record<string, unknown>;
  jobs: {
    review: Job;
    "review-again": Job;
    post: Job;
    start: Job;
    "take-back-approval": Job;
  };
};

const render = (agent: ReviewAgent, approve = true) =>
  renderReviewWorkflow({
    agent,
    approve,
    cliVersion: "2.30.0",
    defaultBranch: "main",
    model: agentFacts[agent].defaultModel,
  });

const parse = (text: string) => Bun.YAML.parse(text) as Workflow;

const secretsIn = (step: Step) =>
  Object.values(step.env ?? {}).filter((value) => value.includes("secrets."));

describe.each([...reviewAgents])("the workflow for %s", (agent) => {
  const workflow = parse(render(agent));
  const {
    post,
    review,
    "review-again": again,
    start,
    "take-back-approval": takeBack,
  } = workflow.jobs;

  it("starts with no permissions and gives the agent's job no way to write", () => {
    expect(workflow.permissions).toEqual({});
    expect(review.permissions).toEqual({
      contents: "read",
      "pull-requests": "read",
    });
    expect(start.permissions).toEqual({ actions: "write" });
    expect(again.permissions).toEqual({
      actions: "write",
      "id-token": "write",
      "pull-requests": "write",
    });
    expect(takeBack.permissions).toEqual({
      checks: "write",
      "id-token": "write",
      "pull-requests": "write",
    });
  });

  it("gives each agent's key to its own step only, and none to the other jobs", () => {
    const keyed = review.steps.filter((step) => secretsIn(step).length > 0);
    const expected =
      agent === "custom" ? [agent] : (["codex", "claude", "cursor"] as const);
    expect(keyed.map(secretsIn)).toEqual(
      expected.map((one) => [`\${{ secrets.${agentFacts[one].secret} }}`]),
    );
    expect(keyed.map((step) => step.if)).toEqual(
      expected.map((one) => `steps.prepare.outputs.agent == '${one}'`),
    );
    expect(
      [again, post, start, takeBack].flatMap(({ steps }) =>
        steps.flatMap(secretsIn),
      ),
    ).toEqual(["${{ secrets.QAWOLF_MERGE_TOKEN }}"]);
  });

  it("puts no expression inside a script", () => {
    const scripts = [again, review, post, start, takeBack].flatMap((job) =>
      job.steps.flatMap((step) => step.run ?? []),
    );
    expect(scripts.filter((script) => script.includes("${{"))).toEqual([]);
  });

  it("installs everything before the key is there, at exact versions", () => {
    const keyedAt = review.steps.findIndex(
      (step) => secretsIn(step).length > 0,
    );
    const installsAfter = review.steps
      .slice(keyedAt)
      .filter((step) => step.run?.includes("npm install"));
    expect(installsAfter).toEqual([]);
    for (const { steps } of [again, review, post, takeBack])
      for (const { uses } of steps)
        if (uses) expect(uses).toMatch(/@[0-9a-f]{40}$/);
  });
});

describe("renderReviewWorkflow", () => {
  it("loads every tool that Claude may use, and no way to start more agents", () => {
    const { steps } = parse(render("claude")).jobs.review;
    const command = steps.find(({ run }) => run?.includes("claude -p"))?.run;
    const listAfter = (flag: string) =>
      new RegExp(`${flag} "([^"]+)"`).exec(command ?? "")?.[1]?.split(",") ??
      [];
    const allowed = listAfter("--allowedTools").map((tool) =>
      tool.replace(/\(.*/, ""),
    );

    const loaded = listAfter("--tools");
    const missing = ["Write", ...allowed].filter(
      (tool) => !loaded.includes(tool),
    );

    expect(missing).toEqual([]);
    expect(loaded).not.toContain("Task");
  });

  it("posts only after the job that holds an old result back", () => {
    for (const approve of [true, false])
      expect(parse(render("codex", approve)).jobs.post.needs).toEqual([
        "review",
        "take-back-approval",
      ]);
  });

  it("passes --no-approve only when approvals are off", () => {
    expect(render("codex", false)).toContain("--no-approve");
    expect(render("codex")).not.toContain("--no-approve");
  });

  it("tells the job that posts that a resolved thread starts it again", () => {
    const { post } = parse(render("codex")).jobs;
    const step = post.steps.find(({ run }) => run?.includes("review post"));
    expect(step?.run).toContain("--wakes-on-resolved-threads");
  });

  it.each([
    ["head-sha", "HEAD_SHA"],
    ["merge-base", "MERGE_BASE"],
  ])("hands %s from the review job to the job that posts", (name, variable) => {
    const { post, review } = parse(render("codex")).jobs;
    const step = post.steps.find(({ run }) => run?.includes("review post"));
    expect(review.outputs[name]).toContain(`steps.prepare.outputs.${name} }`);
    expect(step?.env?.[variable]).toContain(`needs.review.outputs.${name} `);
    expect(step?.run).toContain(`--${name} "$${variable}"`);
  });

  it("hands the problem with the key from any agent's step to the job that posts", () => {
    const { post, review } = parse(render("codex")).jobs;
    const step = post.steps.find(({ run }) => run?.includes("review post"));
    const keyed = review.steps.filter((one) => secretsIn(one).length > 0);
    expect(review.outputs["key-problem"]).toBe(
      `\${{ ${keyed.map(({ id }) => `steps.${id}.outputs.key-problem`).join(" || ")} }}`,
    );
    expect(step?.env?.["KEY_PROBLEM"]).toContain(
      "needs.review.outputs.key-problem ",
    );
    expect(step?.run).toContain('--key-problem "$KEY_PROBLEM"');
  });

  it("refuses a model name that could add lines to the file", () => {
    expect(() =>
      renderReviewWorkflow({
        agent: "codex",
        approve: true,
        cliVersion: "2.30.0",
        defaultBranch: "main",
        model: "x\n    permissions: write-all",
      }),
    ).toThrow("not a model name");
  });
});
