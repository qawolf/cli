const pausedBecause: Readonly<Record<string, string>> = {
  "no-owner": "it runs AI and no person owns it",
  "owner-left-team": "its owner is no longer a member of the team",
};

export const loopMessages = {
  stayedPaused: (write: {
    command: string;
    loopId: string;
    pausedReason: string | undefined;
  }) => ({
    error: `qawolf ${write.command} saved loop ${write.loopId}, but it is still paused${
      write.pausedReason === undefined
        ? "."
        : `: ${pausedBecause[write.pausedReason] ?? write.pausedReason}.`
    }`,
    errorBody: `Take ownership as a signed-in user to resume it: qawolf loop takeOwnership --loop-id ${write.loopId}`,
  }),
} as const;
