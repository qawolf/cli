export const recordingMessages = {
  noRunnerIdForHistory:
    "Name the runner whose recordings to read with --runner <id> or QAWOLF_RUNNER_ID. History stays readable after the runner terminates.",
  unsupported:
    "This runner has no screen to record. Launch a browser, mobile, Windows, or Mac runner instead.",
  screenNotReady:
    "The runner's screen is not ready to record yet. On a browser runner, retry in a second or two. On a mobile, Windows, or Mac runner, a run must claim the device first. Run a flow on it with qawolf runner run, or turn on runner record auto before the next full run.",
  inProgress:
    "A recording is already in progress. Use runner record status to check its mode and id. Stop a manual recording by id, or wait for the run to finish an automatic recording.",
  notFound:
    "That recording was not found on the runner. Use runner record status for the active recording or runner list-recordings for published history.",
  idUsed:
    "That recording id has already been used. Start a new recording with a new UUID.",
  failed:
    "The recording operation failed. If this was a stop, retry it with the same recording id to finish stopping or publishing it. Check runner list-recordings for its published status.",
  failedCapture:
    "The recording failed. Check runner list-recordings for its published status.",
  recordingId: (id: string) => `Recording id: ${id}.`,
} as const;
