import { publicContractsV1 } from "@qawolf/api-contracts/v1";
import { z } from "zod";

import type { CommandResult } from "~/shell/commandContext.js";

type InspectInput = z.input<typeof publicContractsV1.attempt.inspect.input>;

type InspectType =
  | "action"
  | "timeline"
  | "network"
  | "request"
  | "snapshot"
  | "screenshot"
  | "console"
  | "log";

export type InspectOptions = {
  actionId?: string;
  attemptId: string;
  endTimeMs?: string;
  endTimestamp?: string;
  evidenceId?: string;
  failed?: boolean;
  format: "html" | "text";
  limit?: string;
  method?: string;
  outputFile?: string;
  requestId?: string;
  screenshotId?: string;
  snapshotId?: string;
  source?: "qawolfTraceCollection" | "serverConsole";
  startTimeMs?: string;
  startTimestamp?: string;
  status?: string;
  type: InspectType;
  urlContains?: string;
};

export function validateOutputFile(options: InspectOptions): CommandResult {
  if (options.type === "screenshot" && !options.outputFile)
    return {
      error: "--output-file is required for screenshot evidence.",
    };
  if (
    options.outputFile &&
    options.format !== "html" &&
    options.type !== "screenshot"
  )
    return {
      error:
        "--output-file is supported only with --snapshot and --format html, or with --screenshot.",
    };
  return undefined;
}
function numberFlag({
  name,
  value,
}: {
  name: string;
  value: string | undefined;
}): number | undefined | { error: string } {
  if (value === undefined) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed)
    ? parsed
    : { error: `Invalid ${name}: ${value}.` };
}
function selectedViewOf(options: InspectOptions): Partial<InspectInput> {
  switch (options.type) {
    case "action":
      return { action: options.actionId };
    case "request":
      return { request: options.requestId };
    case "snapshot":
      return { snapshot: options.snapshotId };
    case "screenshot":
      return { screenshot: options.screenshotId };
    case "timeline":
    case "network":
    case "console":
    case "log":
      return { [options.type]: true };
  }
}
export function inspectInputOf(
  options: InspectOptions,
): { input: InspectInput } | { error: string } {
  const numbers = {
    endTimeMs: numberFlag({ name: "--end-time-ms", value: options.endTimeMs }),
    limit: numberFlag({ name: "--limit", value: options.limit }),
    startTimeMs: numberFlag({
      name: "--start-time-ms",
      value: options.startTimeMs,
    }),
    status: numberFlag({ name: "--status", value: options.status }),
  };
  const invalid = Object.values(numbers).find(
    (value) => typeof value === "object",
  );
  if (invalid) return invalid;
  const parsed = publicContractsV1.attempt.inspect.input.safeParse({
    ...selectedViewOf(options),
    attemptId: options.attemptId,
    endTimeMs: numbers.endTimeMs,
    endTimestamp: options.endTimestamp,
    evidenceId: options.evidenceId,
    failed: options.failed,
    format: options.format,
    limit: numbers.limit,
    method: options.method,
    source: options.source,
    startTimeMs: numbers.startTimeMs,
    startTimestamp: options.startTimestamp,
    status: numbers.status,
    urlContains: options.urlContains,
  });
  return parsed.success
    ? { input: parsed.data }
    : { error: z.prettifyError(parsed.error) };
}
