type ArtifactInput =
  | { bytes: Uint8Array; status: "available" }
  | {
      status:
        | "expired-url"
        | "not-found"
        | "timed-out"
        | "too-large"
        | "unavailable";
    }
  | { status: "not-captured" | "signing-failed" };

export type InspectType =
  | "action"
  | "timeline"
  | "network"
  | "request"
  | "snapshot"
  | "screenshot"
  | "console"
  | "log";

export type ScreenshotRequest = {
  artifacts: { trace: ArtifactInput };
  attemptId: string;
  flowId: string;
  runId: string;
  screenshotId: string;
};

export type InvestigationResult = Record<string, unknown> & {
  binary?: { bytesBase64: string; extension: "html" | "jpeg" };
};

export type InspectOptions = {
  actionId?: string;
  afterEvidence?: string;
  attemptId: string;
  beforeAction?: string;
  beforeEvidence?: string;
  beforeRequest?: string;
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
