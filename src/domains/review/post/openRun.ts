import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { readPullRequest } from "~/domains/review/pullRequest/readPullRequest.js";
import type { Fs } from "~/shell/fs.js";

import { currentAbilities } from "./abilities.js";
import { readInputs } from "./readInputs.js";
import type { Run } from "./readRun.js";
import { PostingError, required } from "./required.js";
import type { Clients, PostContext, ReviewInputs } from "./types.js";
import { whyMoved } from "./whyMoved.js";

export type ReviewPostOptions = {
  /** False with `--no-approve`. */
  approve: boolean;
  /** False with `--no-fix`. */
  fix: boolean;
  /** The commit the review job read, or empty when it never got that far. */
  headSha: string;
  keyProblem?: string;
  mergeBase?: string;
  resultFile: string;
  wakesOnResolvedThreads?: boolean;
};

export type RunInput = Pick<PostContext, "log" | "reportProblem"> & {
  clients: Clients;
  fs: Pick<Fs, "pathExists" | "readFile">;
  options: ReviewPostOptions;
  run: Run;
};

type OpenRun =
  | { reason: string; type: "moved" }
  | {
      context: PostContext;
      inputs: ReviewInputs;
      /** Why the pull request is no longer the change that was read, if so. */
      readMove: () => Promise<string | undefined>;
      type: "open";
    };

function isWokenByThreads(
  { postsAs, wakesOnResolvedThreads = false }: Clients,
  summary: ReviewInputs["summary"],
): boolean {
  const canAppEditSummary =
    summary === undefined || summary.authorLogin === `${postsAs}[bot]`;
  return wakesOnResolvedThreads && canAppEditSummary;
}

/** Reads the pull request, as long as it is still the change the agent read. */
export async function openRun(
  {
    clients,
    log,
    options: {
      fix,
      headSha: reviewed,
      mergeBase: reviewedBase,
      wakesOnResolvedThreads = false,
    },
    reportProblem,
    run: { repository, runUrl, serverUrl },
  }: RunInput,
  pullRequest: number,
  /** People whose rights matter, besides those in the threads and reviews. */
  others: readonly string[] = [],
): Promise<OpenRun> {
  const ref = { github: clients.posting, number: pullRequest, repository };
  const read = async () =>
    required(await readPullRequest(ref), "show the pull request");
  const found = await read();
  // Anyone who can push can start this workflow by hand, for any number.
  if (!found.hasHeadInThisRepository)
    throw new PostingError(reviewPostMessages.fromFork);
  const headSha = reviewed || found.headSha;
  const mergeBase = reviewedBase || undefined;
  const moveOf = (pullRequest: typeof found) =>
    whyMoved({ clients, headSha, mergeBase, pullRequest, repository });
  const reason = await moveOf(found);
  if (reason !== undefined) return { reason, type: "moved" };
  const inputs = await readInputs(ref, found, others);
  const fixer = fix ? clients.workflow : undefined;
  return {
    context: {
      abilities:
        fixer === undefined
          ? {
              ...currentAbilities,
              fixesBlocking: false,
              fixesSuggestions: false,
            }
          : currentAbilities,
      clients,
      fixer,
      links: { headSha, pullRequest, repository, serverUrl },
      log,
      mergeBase,
      reportProblem,
      repositoryPath: `/repos/${repository}`,
      runUrl,
      waitsForThreads:
        wakesOnResolvedThreads && isWokenByThreads(clients, inputs.summary),
    },
    inputs,
    readMove: async () => moveOf(await read()),
    type: "open",
  };
}
