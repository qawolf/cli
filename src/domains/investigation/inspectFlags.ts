import type { CommandResult } from "~/shell/commandContext.js";

import type { InspectOptions, InspectType } from "./types.js";

const defaultInspectLimit = "20";
const maxInspectLimit = 100;

const filterSelectors: [keyof InspectOptions, string, InspectType[]][] = [
  ["beforeAction", "--before-action", ["timeline"]],
  ["beforeRequest", "--before-request", ["network"]],
  ["afterEvidence", "--after-evidence", ["console"]],
  ["beforeEvidence", "--before-evidence", ["log"]],
  ["evidenceId", "--evidence-id", ["console", "log"]],
  ["limit", "--limit", ["timeline", "network", "console", "log"]],
  ["startTimeMs", "--start-time-ms", ["network", "console"]],
  ["endTimeMs", "--end-time-ms", ["network", "console"]],
  ["startTimestamp", "--start-timestamp", ["log"]],
  ["endTimestamp", "--end-timestamp", ["log"]],
  ["source", "--source", ["log"]],
  ["method", "--method", ["network"]],
  ["status", "--status", ["network"]],
  ["urlContains", "--url-contains", ["network"]],
  ["failed", "--failed", ["network"]],
];

function inapplicableFilter(options: InspectOptions): CommandResult {
  for (const [field, flag, selectors] of filterSelectors) {
    if (options[field] === undefined || selectors.includes(options.type))
      continue;
    const allowed = selectors.map((selector) => `--${selector}`).join(", ");
    return {
      error: `${flag} does not apply to --${options.type}; use it with ${allowed}.`,
    };
  }
  return undefined;
}

function numberFlag(
  value: string | undefined,
  name: string,
  options: { integer?: boolean; max?: number; min?: number } = {},
): number | undefined | { error: string } {
  if (value === undefined) return undefined;
  const parsed = Number(value);
  if (
    !Number.isFinite(parsed) ||
    (options.integer === true && !Number.isInteger(parsed)) ||
    (options.min !== undefined && parsed < options.min)
  )
    return { error: `Invalid ${name}: ${value}.` };
  if (options.max !== undefined && parsed > options.max)
    return { error: `${name} must be at most ${options.max}, got ${value}.` };
  return parsed;
}

function timestampFlag(
  value: string | undefined,
  name: string,
): string | undefined | { error: string } {
  if (value === undefined) return undefined;
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed))
    return {
      error: `Invalid ${name}: ${value}. Use an ISO 8601 timestamp such as 2026-01-31T12:00:00Z.`,
    };
  return new Date(parsed).toISOString();
}

function validateSelection(options: InspectOptions): CommandResult {
  if (options.type === "action" && !options.actionId)
    return { error: "--action requires an evidence ID." };
  if (options.type === "request" && !options.requestId)
    return { error: "--request requires an evidence ID." };
  if (options.type === "snapshot" && !options.snapshotId)
    return { error: "--snapshot requires an evidence ID." };
  if (options.type === "screenshot" && !options.screenshotId)
    return { error: "--screenshot requires an evidence ID." };
  if (options.format === "html" && options.type !== "snapshot")
    return { error: "--format html is supported only with --snapshot." };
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
  if (options.evidenceId !== undefined && options.afterEvidence !== undefined)
    return { error: "Use --evidence-id or --after-evidence, not both." };
  return undefined;
}

export type InspectFilters = {
  endTimeMilliseconds: number | undefined;
  endTimestamp: string | undefined;
  limit: number;
  startTimeMilliseconds: number | undefined;
  startTimestamp: string | undefined;
  status: number | undefined;
};

export function parseInspectFlags(
  options: InspectOptions,
): InspectFilters | CommandResult {
  const invalid = validateSelection(options) ?? inapplicableFilter(options);
  if (invalid) return invalid;
  const limit = numberFlag(options.limit ?? defaultInspectLimit, "--limit", {
    integer: true,
    max: maxInspectLimit,
    min: 1,
  });
  if (typeof limit !== "number") return limit;
  const startTimeMilliseconds = numberFlag(
    options.startTimeMs,
    "--start-time-ms",
  );
  if (typeof startTimeMilliseconds === "object") return startTimeMilliseconds;
  const endTimeMilliseconds = numberFlag(options.endTimeMs, "--end-time-ms");
  if (typeof endTimeMilliseconds === "object") return endTimeMilliseconds;
  const status = numberFlag(options.status, "--status", {
    integer: true,
    min: 0,
  });
  if (typeof status === "object") return status;
  const startTimestamp = timestampFlag(
    options.startTimestamp,
    "--start-timestamp",
  );
  if (typeof startTimestamp === "object") return startTimestamp;
  const endTimestamp = timestampFlag(options.endTimestamp, "--end-timestamp");
  if (typeof endTimestamp === "object") return endTimestamp;
  return {
    endTimeMilliseconds,
    endTimestamp,
    limit,
    startTimeMilliseconds,
    startTimestamp,
    status,
  };
}
