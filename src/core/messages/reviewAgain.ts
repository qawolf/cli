export const reviewAgainMessages = {
  cantPush:
    "The person who asked for a review can't push to this repository, so none started.",
  notAsked: "The comment doesn't ask for a review.",
  notStarted: (runUrl: string) =>
    `I couldn’t start a new review. [The run’s log](${runUrl}) says why.`,
  skipped: (reason: string) =>
    `No new review: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`,
  started: ({
    commit,
    summaryUrl,
  }: {
    commit: string;
    summaryUrl: string | undefined;
  }) =>
    `Reviewing all of ${commit} again. In about 5 minutes ${
      summaryUrl === undefined
        ? "the result is in a comment here."
        : `[my summary](${summaryUrl}) has the new result.`
    }`,
};
