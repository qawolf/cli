import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { fixMessage } from "~/core/review/fix/fixMessage.js";
import { shortCommit } from "~/core/review/render/links.js";
import type { ReviewedView } from "~/core/review/render/summaryView.js";
import type { ReviewState } from "~/core/review/state.js";
import { commitOnBranch } from "~/domains/review/fix/commitOnBranch.js";
import type { PreparedFixes } from "~/domains/review/fix/prepareFixes.js";
import { startReview } from "~/domains/review/fix/startReview.js";
import type { Summary } from "~/domains/review/pullRequest/readSummary.js";

import { finish, type PostOutcome } from "./finish.js";
import { PostingError } from "./required.js";
import type { PostContext, ReviewInputs } from "./types.js";

type Pushed =
  | { outcome: PostOutcome; type: "done" }
  /** GitHub took no commit. `summary` still says that it is being fixed. */
  | { summary: Summary; type: "refused" };

/** One commit for every fix, on top of exactly the reviewed commit, and then its review. */
export async function pushFix(
  context: PostContext,
  inputs: ReviewInputs,
  {
    fix: { files, fixes },
    readMove,
    state,
    view,
  }: {
    fix: PreparedFixes;
    readMove: () => Promise<string | undefined>;
    /** Without this fix. */
    state: ReviewState;
    view: ReviewedView;
  },
): Promise<Pushed> {
  const { fixer, links, log, reportProblem } = context;
  const { headSha, pullRequest, repository } = links;
  if (fixer === undefined) throw new Error("There is no client to fix with.");
  const ids = fixes.map(({ id }) => id);
  const fixing = state.findings.filter(
    ({ id, level }) => level === "blocking" && ids.includes(id),
  ).length;
  const counted = {
    ...state,
    fixPasses: state.fixPasses + (fixing > 0 ? 1 : 0),
  };
  const fixingSuggestions = fixes.length - fixing;
  const now = { ...view, fixing, fixingSuggestions };
  // The pass is counted before the commit, so a run that stops halfway can't add passes.
  const said = await finish(context, inputs, { state: counted, view: now });
  const next = { ...inputs, summary: said.summary };

  const pushed = await commitOnBranch({
    branch: inputs.pullRequest.headRef,
    expectedHead: headSha,
    files,
    github: fixer,
    message: fixMessage(fixes),
    repository,
  });
  if (pushed.type === "failed") {
    const reason = await readMove();
    if (reason === undefined) {
      reportProblem(reviewPostMessages.fixRefused(pushed.reason));
      return { summary: { ...said.summary, state }, type: "refused" };
    }
    await finish(context, next, { state, view });
    return { outcome: { reason, type: "moved" }, type: "done" };
  }

  const { commit } = pushed;
  log(reviewPostMessages.fixPushed(shortCommit(commit)));
  try {
    const lastFix = { commit, findings: ids };
    await finish(context, next, { state: { ...counted, lastFix }, view: now });
  } catch (error) {
    // The commit is there, so its review has to start whatever else fails.
    if (!(error instanceof PostingError)) throw error;
    reportProblem(error.message);
  }
  const started = await startReview({
    github: fixer,
    pullRequest,
    repository,
  });
  if (started.type === "failed")
    reportProblem(
      reviewPostMessages.reviewNotStarted(pullRequest, started.message),
    );
  return { outcome: { ...said, commit }, type: "done" };
}
