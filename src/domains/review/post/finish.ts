import { headingOf } from "~/core/review/render/heading.js";
import { renderSummary } from "~/core/review/render/summary.js";
import type { SummaryView } from "~/core/review/render/summaryView.js";
import type { ReviewState } from "~/core/review/state.js";
import type { Summary } from "~/domains/review/pullRequest/readSummary.js";

import { type CheckConclusion, postCheck } from "./postCheck.js";
import type { PostContext, ReviewInputs } from "./types.js";
import { writeSummary } from "./writeSummary.js";

export type PostOutcome =
  | {
      /** The fix this run pushed. */
      commit?: string;
      heading: string;
      /** As it is now, for a step that writes it again. */
      summary: Summary;
      type: "posted";
      url: string;
    }
  | { reason: string; type: "moved" };

function conclusionOf(view: SummaryView): CheckConclusion {
  const isBlocked =
    view.type !== "reviewed" || view.blocking.length > 0 || view.isRestUnseen;
  if (isBlocked) return "failure";
  return view.toDecide.length > 0 ? "neutral" : "success";
}

/** The summary comes first, because the check links to it. */
export async function finish(
  context: PostContext,
  inputs: ReviewInputs,
  { state, view }: { state: ReviewState; view: SummaryView },
): Promise<Extract<PostOutcome, { type: "posted" }>> {
  const { clients, links, mergeBase, repositoryPath } = context;
  const body = renderSummary({ links, state, view });
  const { commentId, url } = await writeSummary(context, inputs.summary, body);
  const { text } = headingOf(view);
  await postCheck({
    clients,
    commit: links.headSha,
    mergeBase,
    conclusion: conclusionOf(view),
    pullRequest: links.pullRequest,
    repositoryPath,
    text,
    url,
  });
  return {
    heading: text,
    summary: {
      authorLogin: inputs.summary?.authorLogin ?? `${clients.postsAs}[bot]`,
      body,
      commentId,
      state,
    },
    type: "posted",
    url,
  };
}
