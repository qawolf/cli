import { mock } from "bun:test";

import { makeCtx, makeFakeUI } from "~/shell/commandContext.testUtils.js";
import type { FlowStamp } from "~/shell/manifest/types.js";
import type { Reporter } from "~/shell/reporter/types.js";
import type { FlowRunError } from "~/domains/runner/errors.js";
import type { RunWebFlowDeps } from "~/domains/runner/runWebFlow.js";
import type { FlowRunResult } from "~/domains/runner/types.js";

import type { RunAndroidFlowDeps } from "~/domains/runner/runAndroidFlow.js";

import type { FlowsRunDeps, FlowsRunFlags } from "./runInternals.js";

export const fakeCwd = "/proj";

export { makeCtx, makeFakeUI };

export function makeReporter(): Reporter {
  return {
    onFlowStart: mock(() => {}),
    onFlowPass: mock(() => {}),
    onFlowFail: mock(() => {}),
    onTestStart: mock(() => {}),
    onTestResult: mock(() => {}),
    onScreenshot: mock(() => {}),
    onRunComplete: mock(() => {}),
  };
}

export function makeFakeRunWebFlowDeps(): RunWebFlowDeps {
  return {} as RunWebFlowDeps;
}

export function makeFakeRunAndroidFlowDeps(): RunAndroidFlowDeps {
  return {} as RunAndroidFlowDeps;
}

export function defaultFlags(): FlowsRunFlags {
  return {
    retries: 0,
    bail: false,
    workers: 1,
    timeout: 30_000,
    video: "off",
    trace: "off",
    har: "off",
    harContent: "omit",
    outputDir: "qawolf-output",
    headed: false,
    browserDeps: true,
    allowNoMatch: false,
  };
}

type DepsOverrides = {
  metaByFile?: Record<
    string,
    { name?: string; target?: string; targets?: readonly string[] }
  >;
  installError?: Error;
  runResults?: FlowRunResult[];
  nowSequence?: readonly number[];
  reporter?: Reporter;
  androidFlowDeps?: RunAndroidFlowDeps;
  stampByFile?: Record<string, FlowStamp>;
  bootAndroid?: (avdNames: string[]) => Promise<void>;
  shutdownAndroid?: () => void;
  createPooledDispatch?: FlowsRunDeps["createPooledDispatch"];
  projectDir?: string;
};

export function makeDeps(overrides: DepsOverrides = {}): FlowsRunDeps {
  const metaByFile = overrides.metaByFile ?? {};
  const runResults = overrides.runResults ?? [];
  let runIdx = 0;
  const nowSeq = overrides.nowSequence ?? [0];
  let nowIdx = 0;
  return {
    peekFlowMeta: mock<FlowsRunDeps["peekFlowMeta"]>((file: string) =>
      Promise.resolve({
        name: metaByFile[file]?.name,
        target: metaByFile[file]?.target,
        ...(metaByFile[file]?.targets && { targets: metaByFile[file].targets }),
      }),
    ),
    installBrowsers: mock<FlowsRunDeps["installBrowsers"]>(() =>
      overrides.installError
        ? Promise.reject(overrides.installError)
        : Promise.resolve(),
    ),
    runWebFlow: mock<FlowsRunDeps["runWebFlow"]>(() =>
      Promise.resolve(
        runResults[runIdx++] ?? runResults[runResults.length - 1]!,
      ),
    ),
    runWebFlowDeps: makeFakeRunWebFlowDeps(),
    runAndroidFlow: mock<FlowsRunDeps["runAndroidFlow"]>(() =>
      Promise.resolve(
        runResults[runIdx++] ?? runResults[runResults.length - 1]!,
      ),
    ),
    runAndroidFlowDeps: overrides.androidFlowDeps ?? "not-wired",
    reporter: overrides.reporter ?? makeReporter(),
    now: mock<() => number>(
      () => nowSeq[Math.min(nowIdx++, nowSeq.length - 1)]!,
    ),
    findFlowStamp: mock<FlowsRunDeps["findFlowStamp"]>((file: string) =>
      Promise.resolve(overrides.stampByFile?.[file]),
    ),
    warn: mock<FlowsRunDeps["warn"]>(() => {}),
    ...(overrides.projectDir !== undefined
      ? { projectDir: overrides.projectDir }
      : {}),
    ...(overrides.createPooledDispatch !== undefined
      ? { createPooledDispatch: overrides.createPooledDispatch }
      : {}),
    ...(overrides.bootAndroid !== undefined
      ? { bootAndroid: overrides.bootAndroid }
      : {}),
    ...(overrides.shutdownAndroid !== undefined
      ? { shutdownAndroid: overrides.shutdownAndroid }
      : {}),
  };
}

export function passResult(
  testCounts: { passed: number; total: number } = { passed: 1, total: 1 },
): FlowRunResult {
  return { passed: true, testCounts, attempts: 1 };
}

export function failResult(
  cause: Error = new Error("flow failed"),
  testCounts: { passed: number; total: number } = { passed: 0, total: 1 },
): FlowRunResult {
  return {
    passed: false,
    testCounts,
    attempts: 1,
    error: Object.assign(new Error("Flow failed on attempt 1"), {
      flowName: "test",
      attempt: 1,
      cause,
    }) as unknown as FlowRunError,
  };
}

// Re-exported from the shell layer so runner tests take every fixture from
// this one module; other domains import it from the shell helper directly.
export { callsOf } from "~/shell/commandContext.testUtils.js";
