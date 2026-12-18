import { describe, expect, it } from "bun:test";
import { publicContractsV1 } from "@qawolf/api-contracts/v1";

import { buildCommandSpecs, type CommandSpec } from "./commandSpecs.js";
import { confirmRequestedResume } from "./requestedResume.js";

const specOf = (group: "loop" | "trigger", name: "find" | "update") => {
  const spec = buildCommandSpecs({
    [group]: { [name]: publicContractsV1[group][name] },
  }).at(0);
  if (!spec) throw new Error(`${group}.${name} spec missing`);
  return spec;
};

const stillPaused = { id: "loop-1", isPaused: true, pausedReason: "no-owner" };

describe("confirmRequestedResume", () => {
  it("fails a loop update that asked to resume but stayed paused", () => {
    const outcome = confirmRequestedResume(
      specOf("loop", "update"),
      { isPaused: false },
      { loop: stillPaused },
    );

    expect(outcome).toEqual({
      error:
        "qawolf loop update saved loop loop-1, but it is still paused: it runs AI and no person owns it.",
      errorBody:
        "Take ownership as a signed-in user to resume it: qawolf loop takeOwnership --loop-id loop-1",
    });
  });

  it("fails a trigger update that asked to resume but stayed paused", () => {
    const outcome = confirmRequestedResume(
      specOf("trigger", "update"),
      { isPaused: false },
      { trigger: { ...stillPaused, pausedReason: "owner-left-team" } },
    );

    expect(outcome?.error).toBe(
      "qawolf trigger update saved loop loop-1, but it is still paused: its owner is no longer a member of the team.",
    );
  });

  it("names no reason when the server gives none", () => {
    const outcome = confirmRequestedResume(
      specOf("loop", "update"),
      { isPaused: false },
      { loop: { id: "loop-1", isPaused: true } },
    );

    expect(outcome).toEqual({
      error: "qawolf loop update saved loop loop-1, but it is still paused.",
      errorBody: "Check why with qawolf loop get --loop-id loop-1",
    });
  });

  it.each<[string, CommandSpec, unknown, unknown]>([
    [
      "a resumed loop",
      specOf("loop", "update"),
      { isPaused: false },
      { loop: { id: "loop-1", isPaused: false } },
    ],
    [
      "an update that did not ask to resume",
      specOf("loop", "update"),
      {},
      { loop: stillPaused },
    ],
    [
      "a command that does not update a loop",
      specOf("loop", "find"),
      { isPaused: false },
      { loop: stillPaused },
    ],
  ])("passes %s through", (_, spec, input, output) => {
    expect(confirmRequestedResume(spec, input, output)).toBeUndefined();
  });
});
