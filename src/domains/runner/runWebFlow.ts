import path from "node:path";
import type {
  WebFlowApiReturnValue,
  WebFlowDefinition,
} from "@qawolf/flows/web";
import { loadFlowDefault } from "./loadFlowDefault.js";
import { createRunner } from "./createRunner.js";
import type {
  FlowDefinition,
  FlowDeps,
  FlowRunResult,
  RunnerDeps,
  RunnerOptions,
} from "./types.js";
import type { WebLaunchDeps, WebLaunchOptions } from "./web/types.js";
import type { FlowRuntimeDeps } from "./flowRuntimeDeps.js";
import { FailWithoutRetryError, FlowRunError } from "./errors.js";
import { initFlowRuntime } from "./initFlowRuntime.js";
import { createLaunch } from "./createLaunch.js";
import {
  initTargetListRuntime,
  notSupported,
  unsupportedWebDepNames,
} from "./runWebFlowUtils.js";
import {
  buildContextSetup,
  initHar,
  initTrace,
  maybeCleanupHar,
  maybeCleanupTrace,
} from "./web/contextSetup.js";

export type RunWebFlowDeps = RunnerDeps &
  WebLaunchDeps & {
    readonly flowRuntimeDeps?: FlowRuntimeDeps;
  };
export type RunWebFlowOptions = RunnerOptions &
  Omit<WebLaunchOptions, "browser">;

export async function runWebFlow({
  deps,
  options,
  flowPath,
}: {
  deps: RunWebFlowDeps;
  options: RunWebFlowOptions;
  flowPath: string;
}): Promise<FlowRunResult> {
  const runtime = { timeout: options.timeout, depsRoot: deps.depsRoot };
  let exported: WebFlowApiReturnValue;
  try {
    await initFlowRuntime(flowPath, runtime);
    exported = await loadFlowDefault<WebFlowApiReturnValue>({
      flowPath,
      depsRoot: deps.depsRoot,
    });
    await initTargetListRuntime(flowPath, exported, runtime);
  } catch (err) {
    const flowName = path.basename(flowPath, path.extname(flowPath));
    return {
      passed: false,
      testCounts: { passed: 0, total: 0 },
      attempts: 1,
      error: new FlowRunError(flowName, 1, err),
    };
  }

  const isLegacy = typeof exported === "function";
  const flowName = isLegacy
    ? path.basename(flowPath, path.extname(flowPath))
    : (exported as WebFlowDefinition).name;
  const runFn = isLegacy
    ? (exported as WebFlowDefinition["run"])
    : (exported as WebFlowDefinition).run;

  const { harMode, harPath } = await initHar(deps.fs, options, flowName);
  const { traceMode, tracePath } = await initTrace(deps.fs, options, flowName);
  const videoSize = { width: 1280, height: 720 };
  const contextSetup = buildContextSetup(videoSize, options, harPath);

  const launchBrowserOpts = {
    headless: !options.headed,
    slowMo: options.slowMo,
    ...(options.executablePath !== undefined
      ? { executablePath: options.executablePath }
      : {}),
  };

  const { launch, cleanup, artifactPaths } = createLaunch({
    browsers: {
      chromium: deps.chromium,
      firefox: deps.firefox,
      webkit: deps.webkit,
    },
    contextSetup,
    launchBrowserOpts,
    signals: deps.signals,
    timeout: options.timeout,
    traceMode,
    tracePath,
  });

  const flowDef: FlowDefinition = {
    name: flowName,
    path: flowPath,
    callback: async (flowDeps: FlowDeps) => {
      const webDeps = {
        ...Object.fromEntries(
          unsupportedWebDepNames.map((name) => [name, notSupported(name)]),
        ),
        ...deps.flowRuntimeDeps,
        launch,
        launchWithGpu: launch,
        isGpuAvailable: () => false,
        inputs: flowDeps.flowInputs,
        workflowInputs: flowDeps.flowInputs,
        setOutput: flowDeps.setOutput,
        failWithoutRetry: () => {
          throw new FailWithoutRetryError("failWithoutRetry");
        },
      };
      await runFn(webDeps as unknown as Parameters<typeof runFn>[0]);
    },
  };

  const runner = createRunner({ deps, options });
  let passed = false;
  try {
    const result = await runner.run(flowDef);
    passed = result.passed;
    return result;
  } finally {
    await cleanup();
    const warn = (message: string) => deps.logger?.warn(message);
    // Each context the flow created has its own HAR/trace path to clean up.
    const assigned = artifactPaths();
    for (const contextHarPath of assigned.harPaths) {
      await maybeCleanupHar(deps.fs, contextHarPath, passed, harMode, warn);
    }
    for (const contextTracePath of assigned.tracePaths) {
      await maybeCleanupTrace(
        deps.fs,
        contextTracePath,
        passed,
        traceMode,
        warn,
      );
    }
  }
}
