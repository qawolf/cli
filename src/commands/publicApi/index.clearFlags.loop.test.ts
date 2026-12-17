import { afterEach, describe, expect, it } from "bun:test";
import { publicContractsV1 } from "@qawolf/api-contracts/v1";

import {
  resetPublicApiCommandMocks,
  runPublicApiCommand as run,
} from "./runPublicApiCommand.testUtils.js";

afterEach(resetPublicApiCommandMocks);

const smartSmoke = [
  "--action-kind",
  "startAgent",
  "--action-instructions",
  "/smart-smoke-suite",
];
const smartSmokeAction = {
  flowIds: [],
  instructions: "/smart-smoke-suite",
  kind: "startAgent",
  tagNames: [],
};

const loopUpdate = [
  "loop",
  "update",
  "--loop-id",
  "loop-id",
  "--name",
  "Smoke",
  "--kind",
  "pullRequest",
  "--repository-pattern",
  "acme/web",
  "--events",
  "opened",
  ...smartSmoke,
];
const loopUpdateInput = {
  action: smartSmokeAction,
  events: ["opened"],
  kind: "pullRequest",
  loopId: "loop-id",
  name: "Smoke",
  repositoryPattern: "acme/web",
  skipDrafts: true,
};

describe("loop update clear flags", () => {
  it("sends only the contract defaults when the flags are left out", async () => {
    const call = await run(loopUpdate);

    expect(call).toHaveBeenCalledWith(
      publicContractsV1.loop.update,
      loopUpdateInput,
    );
  });

  it("sends false or an empty list for each clear flag", async () => {
    const call = await run([
      ...loopUpdate,
      "--no-is-paused",
      "--no-skip-drafts",
      "--no-action-investigate-failures",
      "--clear-action-skills",
    ]);

    expect(call).toHaveBeenCalledWith(publicContractsV1.loop.update, {
      ...loopUpdateInput,
      action: { ...smartSmokeAction, investigateFailures: false, skills: [] },
      isPaused: false,
      skipDrafts: false,
    });
  });

  it("refuses skills together with --clear-action-skills", async () => {
    const error = await run([
      ...loopUpdate,
      "--action-skills",
      "smart-smoke",
      "--clear-action-skills",
    ]).catch((caught: unknown) => caught);

    expect(String(error)).toContain(
      "cannot be used with option '--action-skills",
    );
  });
});

const triggerUpdate = [
  "trigger",
  "update",
  "--trigger-id",
  "trigger-id",
  "--name",
  "Smoke",
  "--kind",
  "deployment",
  ...smartSmoke,
];
const triggerUpdateInput = {
  action: smartSmokeAction,
  environmentIds: [],
  kind: "deployment",
  name: "Smoke",
  triggerId: "trigger-id",
};

describe("trigger update clear flags", () => {
  it("sends only the contract defaults when the flags are left out", async () => {
    const call = await run(triggerUpdate);

    expect(call).toHaveBeenCalledWith(
      publicContractsV1.trigger.update,
      triggerUpdateInput,
    );
  });

  it("sends false or an empty list for each clear flag", async () => {
    const call = await run([
      ...triggerUpdate,
      "--no-is-paused",
      "--no-action-investigate-failures",
      "--clear-action-skills",
    ]);

    expect(call).toHaveBeenCalledWith(publicContractsV1.trigger.update, {
      ...triggerUpdateInput,
      action: { ...smartSmokeAction, investigateFailures: false, skills: [] },
      isPaused: false,
    });
  });
});

describe("create clear flags", () => {
  it("sends false for loop create --no-skip-drafts and --no-action-investigate-failures", async () => {
    const [, , , , ...configuration] = loopUpdate;
    const call = await run([
      "loop",
      "create",
      ...configuration,
      "--no-skip-drafts",
      "--no-action-investigate-failures",
    ]);
    const { loopId: _, ...created } = loopUpdateInput;

    expect(call).toHaveBeenCalledWith(publicContractsV1.loop.create, {
      ...created,
      action: { ...smartSmokeAction, investigateFailures: false },
      skipDrafts: false,
    });
  });

  it("sends false for trigger create --no-action-investigate-failures", async () => {
    const [, , , , ...configuration] = triggerUpdate;
    const call = await run([
      "trigger",
      "create",
      ...configuration,
      "--no-action-investigate-failures",
    ]);
    const { triggerId: _, ...created } = triggerUpdateInput;

    expect(call).toHaveBeenCalledWith(publicContractsV1.trigger.create, {
      ...created,
      action: { ...smartSmokeAction, investigateFailures: false },
    });
  });
});
