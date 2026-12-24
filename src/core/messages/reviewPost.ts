import { listSome } from "~/core/review/listSome.js";
import {
  mergeTokenName,
  type ReviewApp,
  reviewAppNames,
  reviewCheckName,
} from "~/core/review/names.js";

const withoutPeriod = (reason: string) => reason.replace(/\.$/, "");

type Refusal = { message: string; status: number };

const isRateLimited = ({ status }: Refusal) => status === 429;

/** What `qawolf review post` says in the team's Actions log. */
export const reviewPostMessages = {
  answerWithoutReply: (id: string) =>
    `Finding ${id} stays open: the review called it answered, but nobody replied to it.`,
  appToken: (app: ReviewApp) => `Posting as the ${reviewAppNames[app]} app.`,
  approvalRefused: (refusals: readonly (Refusal & { login: string })[]) =>
    `GitHub refused the approval ${refusals.map(({ login, message }) => `by ${login}: ${withoutPeriod(message)}`).join("; ")}. The review still counts, and a person has to approve.`,
  autoFixOff:
    "The review skill's auto-fix is off, so nothing is fixed without being asked. Reply to a finding to ask for its fix.",
  autoFixUnknown:
    "The review skill's auto-fix is not fast, all or off, so only Fast pull requests are fixed without being asked.",
  autoMergeFailed: (reason: string) =>
    `GitHub did not change auto-merge: ${withoutPeriod(reason)}. Check it on the pull request.`,
  autoMergeNeedsCheck: (branch: string) =>
    `This review does not turn on auto-merge, because its check is not required on ${branch}, so a new commit could merge before its review. Make ${reviewCheckName} required under Settings, Rules.`,
  autoMergeNeedsReview: (branch: string) =>
    `This review does not turn on auto-merge, because a person has to look at this pull request and ${branch} does not require a review.`,
  autoMergeNeedsToken: (workflows: readonly string[]) =>
    `This review does not turn on auto-merge, because GitHub starts no workflow after a merge by this workflow's own token, and these run after a merge: ${listSome(workflows)}. The author can turn it on. To let the review do it, add the ${mergeTokenName} secret, a token that can write contents and pull requests in this repository.`,
  autoMergeNotAllowed:
    "Auto-merge is off in this repository, so a person merges. Turn on Allow auto-merge under Settings, General.",
  autoMergeRefused: (reason: string) =>
    `GitHub did not turn on auto-merge: ${withoutPeriod(reason)}. A person merges this one.`,
  autoMergeUnknown:
    "The review skill's auto-merge is none of fast, all and off, so this review turns on auto-merge for no pull request.",
  commentsUnknown:
    "The review skill's comments is none of blocking, bugs and all, so this review posts real bugs and no nitpicks.",
  baseMoved:
    "The pull request's base changed while this review ran, so the rest was not posted. The run for the new base reviews it. If there is none, run the review workflow by hand.",
  badHeadSha:
    "--head-sha must be the full commit the review job read, 40 characters long.",
  badMergeBase:
    "--merge-base must be the full commit the review job found, 40 characters long.",
  badPullRequest: "--pull-request must be the pull request's number.",
  badResult: (reason: string) =>
    `The result file can't be used: ${reason} Nothing in it was posted.`,
  eventUnreadable: (reason: string) =>
    `Can't read the event that started this run: ${withoutPeriod(reason)}. Run this command inside the review workflow.`,
  fallbackToken: (reason: string) => `Posting as github-actions. ${reason}`,
  fixLeftOut: (id: string, reason: string) =>
    `Finding ${id} is not fixed in this run: ${reason}`,
  fixPassesUsed: (count: number) =>
    `This review already pushed ${count} fixes to this pull request, so what is still blocking is left for a person.`,
  fixPushed: (commit: string) => `Pushed the fix as ${commit}.`,
  fixRefused: (refusal: Refusal) =>
    `GitHub did not take the fix: ${withoutPeriod(refusal.message)}. The findings stay open. ${isRateLimited(refusal) ? "Run this job again." : "Check that this job has contents: write."}`,
  fromFork:
    "The pull request is from a fork, so this workflow does not review it.",
  incomplete: (problems: readonly string[]) =>
    `The review was posted, but not all of it. ${problems.join(" ")}`,
  leftOut: (parts: readonly string[]) =>
    `Left out of the review, because the agent wrote it in the wrong shape: ${parts.join("; ")}.`,
  lineRefused:
    "GitHub refused a comment on one of the lines, so the comments are posted one by one.",
  learned: (count: number) =>
    count === 0
      ? "This pull request taught nothing new."
      : `Kept ${count === 1 ? "one lesson" : `${count} lessons`} from this pull request.`,
  learnFailed: (reason: string) =>
    `Could not keep what this pull request taught: ${withoutPeriod(reason)}. Run this job again.`,
  mergeQueue: (passed: boolean) =>
    passed
      ? "The pull request passed its review, so its commit in the merge queue passes too."
      : "The pull request has no passing review, so its commit in the merge queue fails.",
  queueCheck: ({
    isReviewStarted,
    passed,
  }: {
    isReviewStarted: boolean;
    passed: boolean;
  }) => {
    if (passed) return "Passed on the pull request";
    return isReviewStarted
      ? "This change had no review yet, so one started"
      : "The pull request has no passing review";
  },
  missing: (name: string) =>
    `${name} is not set. Run this command inside the review workflow.`,
  notInQueue:
    "GitHub does not show this commit in the merge queue for that pull request, so the check posts as github-actions.",
  notInQueueRefused:
    "GitHub does not show this commit in the merge queue for that pull request, and there is no GH_TOKEN to post the check as github-actions, so nothing was posted.",
  moved: (now: string) =>
    `The pull request moved to ${now} while this review ran, so the rest was not posted. The run for that commit reviews it.`,
  fileLeft: "The pull request no longer changes this file.",
  filesNotCompared: (reason: string) =>
    `Findings on files that the pull request no longer changes stay open, because GitHub did not compare the files: ${reason}`,
  noResult: "The review job left no result file.",
  noToken:
    "There is no token to post with. Pass GH_TOKEN: ${{ github.token }} to this step.",
  noAnswer: (reason: string) =>
    `There is no answer to post. ${reason} Run all jobs of this run again.`,
  nothingFixed:
    "None of the suggestions could be fixed. The lines above say why.",
  outdatedApprovals: (count: number) =>
    count === 0
      ? "This review has no approval that is out of date."
      : "Took back this review's approval, because it was out of date.",
  baseChangedCheck: "Waiting for a review against the new base branch",
  skippedCheck: "Not reviewed, as your review skill says",
  reactionRefused: (reason: string) =>
    `GitHub did not take a reaction to a comment that says the same: ${withoutPeriod(reason)}. The review still counts it.`,
  replyAnswered: (kind: string) => `Answered the reply (${kind}).`,
  reviewNotStarted: (pullRequest: number, refusal: Refusal) =>
    `Could not start the review of #${pullRequest}: ${withoutPeriod(refusal.message)}. ${isRateLimited(refusal) ? "Wait a few minutes." : "Check that this job has actions: write."} Then push to that branch, or run the review workflow by hand for pull request ${pullRequest}.`,
  ruleFailed: (check: string, reason: string) =>
    `Could not suggest the rule "${check}": ${withoutPeriod(reason)}. Run this job again.`,
  ruleOpened: (url: string) => `Suggested a new rule: ${url}`,
  ruleReady: (url: string, reason: string) =>
    `GitHub did not let this workflow open the pull request for a new rule: ${withoutPeriod(reason)}. The branch is ready, so open it here: ${url}`,
  ruleWaiting: (check: string) =>
    `The rule "${check}" waits, because 5 suggested rules are already open.`,
  posted: (heading: string, url: string) => `${heading}: ${url}`,
  refused: (doing: string, reason: string, status: number) =>
    `GitHub did not ${doing}: ${withoutPeriod(reason)}${status === 0 ? "" : ` (HTTP ${status})`}. ${
      status === 401 || status === 403 || status === 404
        ? "Check that this job has the permissions checks: write, contents: read and pull-requests: write."
        : "Run this job again."
    }`,
  reviewerRefused: (handle: string, reason: string) =>
    `GitHub refused to request ${handle}: ${withoutPeriod(reason)}.`,
  runReleased: (id: number) =>
    `Started the CI run ${id}, which GitHub held because this review pushed the commit.`,
  runsNotReleased: (refusal: Refusal) =>
    `Could not start the CI that GitHub holds on the fix: ${withoutPeriod(refusal.message)}. ${isRateLimited(refusal) ? "Run this job again" : "Check that this job has actions: write"}, or approve the waiting runs on the pull request.`,
  slowNotFixed:
    "This pull request is Slow, so nothing is fixed without being asked. Reply to a finding to ask for its fix, or set auto-fix to all in the review skill.",
  reasonNotPosted: (reason: string) =>
    `The reason why a finding is still open could not be posted in its thread. ${reason}`,
  threadNotReopened: (refusal: Refusal) =>
    `The thread of a finding that is still open could not be reopened: ${withoutPeriod(refusal.message)}.`,
  threadNotResolved: (refusal: Refusal) =>
    `A settled thread could not be resolved: ${withoutPeriod(refusal.message)}. The reply is there. ${isRateLimited(refusal) ? "Resolve it on the pull request." : "Giving the job contents: write lets it resolve threads."}`,
  waitingForGitHub: (waitMs: number) =>
    `GitHub asked this job to slow down. Trying again in ${Math.ceil(waitMs / 1000)} seconds.`,
};
