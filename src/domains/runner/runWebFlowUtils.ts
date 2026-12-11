import { parseExecutionTarget } from "@qawolf/flow-targets";
import type { WebFlowApiReturnValue } from "@qawolf/flows/web";
import { runnerMessages } from "~/core/messages/index.js";
import {
  initFlowRuntime,
  type InitFlowRuntimeOptions,
} from "./initFlowRuntime.js";
import { unsupportedSharedDepNames } from "./unsupportedDepNames.js";

export function normalizeBrowserName(
  browser?: "chrome" | "chromium" | "firefox" | "msedge" | "webkit",
): "chromium" | "firefox" | "webkit" {
  if (browser === "chrome" || browser === "msedge") return "chromium";
  if (browser === "firefox") return "firefox";
  if (browser === "webkit") return "webkit";
  return "chromium";
}

export function notSupported(name: string): () => never {
  return () => {
    throw new Error(runnerMessages.notSupportedInCli(name));
  };
}

export const unsupportedWebDepNames = [
  ...unsupportedSharedDepNames,
  "launchElectron",
  "readQRCode",
  "saveBaselineScreenshot",
  "selectors",
  "devices",
] as const;

/**
 * @qawolf/flows runs a target list on the runtime target, not on the flow's
 * own. A list with one entry is the same as that target alone, so this makes
 * the entry the runtime target. A longer list is left as is.
 */
export async function initTargetListRuntime(
  flowPath: string,
  exported: WebFlowApiReturnValue,
  options: InitFlowRuntimeOptions,
): Promise<void> {
  if (typeof exported === "function") return;
  const input = exported.target;
  const target =
    typeof input === "object" && "target" in input ? input.target : input;
  if (typeof target === "string" || "meta" in target || target.length !== 1)
    return;
  await initFlowRuntime(flowPath, {
    ...options,
    target: parseExecutionTarget(target[0]),
  });
}
