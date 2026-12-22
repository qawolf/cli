import { describe, expect, it } from "bun:test";

import { chooseVersions, planWorkflow } from "./planReviewFiles.js";
import {
  renderReviewWorkflow,
  type WorkflowChoices,
} from "./renderReviewWorkflow.js";

const choices: WorkflowChoices = {
  agent: "codex",
  approve: true,
  cliVersion: "2.30.0",
  defaultBranch: "main",
  model: "gpt-6.2-sol",
};
const written = renderReviewWorkflow(choices);

describe("planWorkflow", () => {
  it("changes nothing on a second run, even after a Windows checkout", () => {
    for (const existing of [written, written.replaceAll("\n", "\r\n")])
      expect(planWorkflow({ choices, existing })).toEqual({ type: "same" });
  });

  it("updates a file nobody has edited", () => {
    const plan = planWorkflow({
      choices: { ...choices, cliVersion: "2.31.0" },
      existing: written,
    });
    expect(plan.type).toBe("update");
  });

  it("leaves a file alone once a person has edited it", () => {
    const existing = written.replace(
      "timeout-minutes: 30",
      "timeout-minutes: 60",
    );
    expect(planWorkflow({ choices, existing })).toEqual({ type: "edited" });
  });

  it("leaves alone a file it never wrote", () => {
    const existing = "name: Our review\non: push\n";
    expect(planWorkflow({ choices, existing })).toEqual({ type: "foreign" });
  });
});

describe("chooseVersions", () => {
  const choose = (cliVersion: string, askedModel?: string) =>
    chooseVersions({
      agent: "codex",
      askedModel,
      cliVersion,
      defaultModel: "new-default",
      existing: renderReviewWorkflow({ ...choices, approve: false }),
    });

  it("keeps the model and the approvals an earlier run set", () => {
    expect(choose("2.31.0")).toEqual({
      approve: false,
      cliVersion: "2.31.0",
      model: "gpt-6.2-sol",
    });
    expect(choose("2.31.0", "other").model).toBe("other");
  });

  it("doesn't move the CLI back when an older one runs init", () => {
    expect(choose("2.29.0").cliVersion).toBe("2.30.0");
  });
});
