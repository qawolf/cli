import { describe, expect, it } from "bun:test";

import { readAutoMerge, runsAfterMerge } from "./autoMerge.js";

describe("readAutoMerge", () => {
  it.each([
    ["auto-merge: all", "all"],
    ['auto-merge: "off"', "off"],
    ["auto-merge: Fast", "fast"],
    ["auto-fix: all", "fast"],
    ["auto-merge: slow", "unknown"],
  ] as const)("reads %s as %s", (line, expected) => {
    expect(readAutoMerge(`---\nmetadata:\n  ${line}\n---\n`)).toBe(expected);
  });
});

describe("runsAfterMerge", () => {
  it.each([
    ["on: push\njobs: {}\n", true],
    ["on: [pull_request, push]\njobs: {}\n", true],
    ["name: CI\n'on':\n- push\njobs: {}\n", true],
    ["on:\n  push:\n    branches: [main]\njobs: {}\n", true],
    ["on:\r\n  pull_request:\r\n    types: [closed]\r\njobs: {}\r\n", true],
    ["on:\n  pull_request:\njobs:\n  push:\n    runs-on: x\n", false],
    ["on:\n  pull_request: # not on push\njobs: {}\n", false],
    ["on: workflow_dispatch\n", false],
  ])("answers for %j", (workflow, expected) => {
    expect(runsAfterMerge(workflow)).toBe(expected);
  });
});
