import type JSZip from "jszip";

export type TraceEvent = {
  file?: string | undefined;
  height?: number | undefined;
  pageId?: string | undefined;
  sha1?: string | undefined;
  timestamp?: number | undefined;
  type: string;
  width?: number | undefined;
};
export type TraceStackFrame = [number, number, number, ...string[]];
export type TraceStacks = {
  files: string[];
  stacks: [number, TraceStackFrame[]][];
};
export type TraceStream = {
  events: TraceEvent[];
  id: string;
  incomplete: boolean;
  malformedLineCount: number;
  stacks: TraceStacks;
};
export type PlaywrightTrace = {
  archive: JSZip;
  artifactBudget: {
    decodedBytes: number;
    events: number;
    members: number;
  };
  incomplete: boolean;
  limits: TraceLimits;
  malformedLineCount: number;
  streams: TraceStream[];
};
export type TraceReadResult =
  | { status: "missing" }
  | { status: "storage-unavailable" }
  | {
      incomplete: boolean;
      malformedLineCount: number;
      reason: "archive-too-large" | "invalid-zip" | "no-trace-stream";
      status: "malformed";
    }
  | { status: "ready" | "incomplete"; trace: PlaywrightTrace };
export type TraceLimits = {
  maxArchiveBytes: number;
  maxBodyBytes: number;
  maxEntryBytes: number;
  maxEvents: number;
  maxItems: number;
  maxMembers: number;
  maxTextBytes: number;
  maxTotalDecodedBytes: number;
};
export const traceLimits: TraceLimits = {
  maxArchiveBytes: 75 * 1024 * 1024,
  maxBodyBytes: 256 * 1024,
  maxEntryBytes: 16 * 1024 * 1024,
  maxEvents: 100_000,
  maxItems: 100,
  maxMembers: 128,
  maxTextBytes: 8 * 1024,
  maxTotalDecodedBytes: 64 * 1024 * 1024,
};
type Coverage = {
  incomplete: boolean;
  malformed: number;
  returned: number;
  total: number;
  truncated: boolean;
};
export type Bounded<Item> = { coverage: Coverage; items: Item[] };
export type TraceScreenshot = {
  height: number | undefined;
  id: string;
  pageId: string | undefined;
  resourceName: string;
  streamId: string;
  timestamp: number | undefined;
  width: number | undefined;
};
