import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { readPullRequest } from "~/domains/review/pullRequest/readPullRequest.js";
import type { Fs } from "~/shell/fs.js";

import { currentAbilities } from "./abilities.js";
import { readInputs } from "./readInputs.js";
import type { Run } from "./readRun.js";
import { PostingError, required } from "./required.js";
import type { Clients, PostContext, ReviewInputs } from "./types.js";

export type ReviewPostOptions = {
  /** False with `--no-approve`. */
  approve: boolean;
  /** False with `--no-fix`. */
  fix: boolean;
  /** The commit the review job read, or empty when it never got that far. */
  headSha: string;
  mergeBase?: string;
  resultFile: string;
};

export type RunInput = Pick<PostContext, "log" | "reportProblem"> & {
  clients: Clients;
  fs: Pick<Fs, "pathExists" | "readFile">;
  options: ReviewPostOptions;
  run: Run;
};

type OpenRun =
  | { headSha: string; type: "moved" }
  | {
      context: PostContext;
      inputs: ReviewInputs;
      /** The pull request's head right now. */
      readHead: () => Promise<string>;
      type: "open";
    };

/** Reads the pull request, as long as it is still at the commit the agent read. */
export async function openRun(
  {
    clients,
    log,
    options: { fix, headSha: reviewed, mergeBase },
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
  if (found.headSha !== headSha)
    return { headSha: found.headSha, type: "moved" };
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
      mergeBase: mergeBase || undefined,
      reportProblem,
      repositoryPath: `/repos/${repository}`,
      runUrl,
    },
    inputs: await readInputs(ref, found, others),
    readHead: async () => (await read()).headSha,
    type: "open",
  };
}
