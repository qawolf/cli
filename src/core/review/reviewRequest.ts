export const reviewAgainCommand = "@qawolf review again";

export const reviewRequestStarts = [
  "@qawolf review",
  "@qawolf re-review",
  "@qawolf rereview",
] as const;

const politeWords = "again|it|now|please|pr|pull request|this";
const reviewRequest = new RegExp(
  `^@qawolf (?:re-?)?review(?:[\\s,]+(?:${politeWords}))*[\\s.!]*$`,
  "i",
);

export const asksForReview = (comment: string): boolean =>
  reviewRequest.test(comment);
