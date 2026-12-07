import { describe, expect, it } from "bun:test";

import {
  type ActionFlags,
  buildRunnerAction,
  parseRunnerAction,
} from "./browserAction.js";

const noFlags: ActionFlags = {
  button: undefined,
  durationMs: undefined,
  from: undefined,
  keys: undefined,
  path: undefined,
  scrollX: undefined,
  scrollY: undefined,
  selector: undefined,
  strategy: undefined,
  text: undefined,
  to: undefined,
  url: undefined,
  x: undefined,
  y: undefined,
};

function keypress(keys: string[]) {
  return buildRunnerAction("keypress", { ...noFlags, keys });
}

describe("buildRunnerAction, keypress", () => {
  it("presses a Control+A chord as the same keys as Control A", () => {
    expect(keypress(["Control+A"])).toEqual(keypress(["Control", "A"]));
    expect(keypress(["Control+A"])).toEqual({
      action: { keys: ["Control", "A"], type: "keypress" },
      ok: true,
    });
  });

  it.each<[string[], string[]]>([
    [["Control+Shift+r"], ["Control", "Shift", "r"]],
    [
      ["Control+Shift", "r"],
      ["Control", "Shift", "r"],
    ],
    [["Enter"], ["Enter"]],
    [["+"], ["+"]],
    [["Shift++"], ["Shift", "+"]],
  ])("reads %p as the keys %p", (keys, pressed) => {
    expect(keypress(keys)).toEqual({
      action: { keys: pressed, type: "keypress" },
      ok: true,
    });
  });
});

describe("parseRunnerAction, keypress", () => {
  it("leaves a chord in JSON keys as it is", () => {
    expect(
      parseRunnerAction({ keys: ["Control+A"], type: "keypress" }),
    ).toEqual({
      action: { keys: ["Control+A"], type: "keypress" },
      ok: true,
    });
  });
});
