export type InspectionCommon = {
  attemptId: string;
  flowId: string;
  runId: string;
  traceStatus:
    | "unchecked"
    | "ready"
    | "partial"
    | "missing"
    | "malformed"
    | "storage-unavailable"
    | "not-applicable";
};
