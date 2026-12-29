export const reviewAgainMessages = {
  baseMoved: "The base changed since the review, so a new one starts.",
  cantPush:
    "The person who asked for a review can't push to this repository, so none started.",
  notAsked: "The comment doesn't ask for a review.",
  notStarted: (runUrl: string) =>
    `I couldn’t start a new review. [The run’s log](${runUrl}) says why.`,
  skipped: (reason: string) =>
    `No new review: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`,
  started: (summaryUrl: string | undefined) =>
    `Reviewing the whole pull request again. In about 5 minutes ${
      summaryUrl === undefined
        ? "the result is in a comment here."
        : `[my summary](${summaryUrl}) has the new result.`
    }`,
};
