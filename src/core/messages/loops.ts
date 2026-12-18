// Only an ownership pause is lifted by taking ownership; for any other pause,
// taking ownership would claim someone's loop and leave it paused.
const ownershipPauses: Readonly<Record<string, string>> = {
  "no-owner": "it runs AI and no person owns it",
  "owner-left-team": "its owner is no longer a member of the team",
};

export const loopMessages = {
  stayedPaused: (write: {
    command: string;
    loopId: string;
    pausedReason: string | undefined;
  }) => {
    const reason =
      write.pausedReason === undefined
        ? undefined
        : ownershipPauses[write.pausedReason];
    const saved = `qawolf ${write.command} saved loop ${write.loopId}, but it is still paused`;
    return reason === undefined
      ? {
          error: `${saved}.`,
          errorBody: `Check why with qawolf loop get --loop-id ${write.loopId}`,
        }
      : {
          error: `${saved}: ${reason}.`,
          errorBody: `Take ownership as a signed-in user to resume it: qawolf loop takeOwnership --loop-id ${write.loopId}`,
        };
  },
} as const;
