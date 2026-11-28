import { publicContractsV1 } from "@qawolf/api-contracts/v1";

import type {
  AuthCommandContext,
  CommandResult,
} from "~/shell/commandContext.js";

import type { InspectFilters } from "./inspectFlags.js";
import { printAnswer } from "./output.js";
import { inspectScreenshot } from "./screenshot.js";
import { inspectSnapshot } from "./snapshot.js";
import type { InspectOptions } from "./types.js";

function selectedId(value: string | undefined, flag: string): string {
  if (value === undefined) throw new Error(`${flag} requires an evidence ID.`);
  return value;
}

export async function inspectFromPlatform(
  ctx: AuthCommandContext,
  options: InspectOptions,
  filters: InspectFilters,
): Promise<CommandResult> {
  const { attemptId } = options;
  const { limit } = filters;
  const api = ctx.platformClient;
  const contracts = publicContractsV1.attempt;
  const timeRange = {
    ...(filters.endTimeMilliseconds !== undefined && {
      endTimeMilliseconds: filters.endTimeMilliseconds,
    }),
    ...(filters.startTimeMilliseconds !== undefined && {
      startTimeMilliseconds: filters.startTimeMilliseconds,
    }),
  };
  switch (options.type) {
    case "timeline":
      return printAnswer(
        ctx,
        await api.callPublicApi(contracts.listActions, {
          attemptId,
          ...(options.beforeAction !== undefined && {
            beforeActionId: options.beforeAction,
          }),
          limit,
        }),
      );
    case "action":
      return printAnswer(
        ctx,
        await api.callPublicApi(contracts.getAction, {
          actionId: selectedId(options.actionId, "--action"),
          attemptId,
        }),
      );
    case "network":
      return printAnswer(
        ctx,
        await api.callPublicApi(contracts.listRequests, {
          attemptId,
          ...(options.beforeRequest !== undefined && {
            beforeRequestId: options.beforeRequest,
          }),
          ...(options.failed === true && { failed: true }),
          limit,
          ...(options.method !== undefined && { method: options.method }),
          ...(filters.status !== undefined && { status: filters.status }),
          ...timeRange,
          ...(options.urlContains !== undefined && {
            urlContains: options.urlContains,
          }),
        }),
      );
    case "request":
      return printAnswer(
        ctx,
        await api.callPublicApi(contracts.getRequest, {
          attemptId,
          requestId: selectedId(options.requestId, "--request"),
        }),
      );
    case "console":
      return printAnswer(
        ctx,
        await api.callPublicApi(contracts.listConsoleMessages, {
          ...(options.afterEvidence !== undefined && {
            afterEvidenceId: options.afterEvidence,
          }),
          attemptId,
          ...(options.evidenceId !== undefined && {
            evidenceId: options.evidenceId,
          }),
          limit,
          ...timeRange,
        }),
      );
    case "log":
      return printAnswer(
        ctx,
        await api.callPublicApi(contracts.listLogLines, {
          attemptId,
          ...(options.beforeEvidence !== undefined && {
            beforeEvidenceId: options.beforeEvidence,
          }),
          ...(filters.endTimestamp !== undefined && {
            endTimestamp: filters.endTimestamp,
          }),
          ...(options.evidenceId !== undefined && {
            evidenceId: options.evidenceId,
          }),
          limit,
          ...(options.source !== undefined && { source: options.source }),
          ...(filters.startTimestamp !== undefined && {
            startTimestamp: filters.startTimestamp,
          }),
        }),
      );
    case "snapshot":
      return inspectSnapshot(ctx, {
        ...options,
        snapshotId: selectedId(options.snapshotId, "--snapshot"),
      });
    case "screenshot":
      return inspectScreenshot(ctx, {
        ...options,
        screenshotId: selectedId(options.screenshotId, "--screenshot"),
      });
  }
}
