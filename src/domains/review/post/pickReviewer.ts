import { z } from "zod";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import type { SummaryReviewer } from "~/core/review/render/summaryView.js";
import { rateLimitedStatus } from "~/shell/github/rateLimit.js";

import {
  chooseOwner,
  includesHandle,
  type OwnerChoice,
} from "./chooseOwner.js";
import { findOwners } from "./findOwners.js";
import { readRequested, type RequestedReviewer } from "./readRequested.js";
import { teamReviews } from "./readReviews.js";
import { PostingError } from "./required.js";
import type { PostContext, ReviewInputs } from "./types.js";

export type ReviewerPick = OwnerChoice & {
  approver: SummaryReviewer | undefined;
};

/** Finds who reviews this. Asks nobody. */
export async function pickReviewer(
  { clients, links, reportProblem, repositoryPath }: PostContext,
  inputs: ReviewInputs,
  named: readonly string[],
): Promise<ReviewerPick> {
  const { authorLogin, requestedPeople, requestedTeams } = inputs.pullRequest;
  const done = teamReviews(inputs.reviews, {
    author: authorLogin,
    canPush: inputs.canPush,
  });
  const verdicts = new Map(
    done
      .filter(({ state }) => state !== "COMMENTED" && state !== "PENDING")
      .map((review) => [review.login, review]),
  );
  const approval = [...verdicts.values()].find(
    ({ commit, state }) => state === "APPROVED" && commit === links.headSha,
  );
  // The app can't read code, so the workflow's token does.
  const client = clients.workflow ?? clients.posting;
  const orElse =
    <Data>(fallback: Data) =>
    (error: unknown): Data => {
      if (!(error instanceof PostingError)) throw error;
      reportProblem(error.message);
      return fallback;
    };
  const { pullRequest: number, repository } = links;
  const requested = await readRequested({
    github: client,
    number,
    repository,
  }).catch(orElse<RequestedReviewer[]>([]));

  const [organization] = repository.split("/");
  const teamsEverAsked = requested
    .map(({ handle }) => handle)
    .filter((handle) => handle.includes("/"));
  const engaged = [
    ...requestedPeople,
    ...requestedTeams.map((slug) => `${organization}/${slug}`),
    ...done.map(({ login }) => login),
    ...teamsEverAsked,
  ];
  const isEngaged = (handle: string) => includesHandle(engaged, handle);
  const owners = await findOwners(
    { client, repositoryPath },
    inputs,
    named,
    isEngaged,
  ).catch(
    orElse<SummaryReviewer[]>(
      named.map((handle) => ({ handle, reason: "named" })),
    ),
  );
  return {
    approver: approval && { handle: approval.login, reason: "approved" },
    ...chooseOwner({ engaged, owners, requested }),
  };
}

export const firstTrusted = (
  owners: readonly SummaryReviewer[],
): SummaryReviewer | undefined =>
  owners.find(({ reason }) => reason !== "named");

export type Asked = {
  refused: boolean;
  reviewer: SummaryReviewer | undefined;
};

async function requestOneReviewer({
  clients,
  handle,
  pullRequest,
  repositoryPath,
  team,
}: {
  clients: PostContext["clients"];
  handle: string;
  pullRequest: number;
  repositoryPath: string;
  team: string | undefined;
}) {
  if (team !== undefined && clients.requestTeamReviewer !== undefined) {
    const proxied = await clients.requestTeamReviewer({
      pullNumber: pullRequest,
      team,
    });
    if (proxied.type !== "unsupported") return proxied;
  }
  return clients.posting.request(z.unknown(), {
    body:
      team === undefined ? { reviewers: [handle] } : { team_reviewers: [team] },
    method: "POST",
    path: `${repositoryPath}/pulls/${pullRequest}/requested_reviewers`,
  });
}

/** Requests the first one GitHub accepts, and answers who the summary should name. */
export async function askReviewer(
  { clients, links, log, repositoryPath }: PostContext,
  { settledOn, toAsk }: OwnerChoice,
): Promise<Asked> {
  for (const candidate of toAsk) {
    const [, team] = candidate.handle.split("/");
    const answer = await requestOneReviewer({
      clients,
      handle: candidate.handle,
      pullRequest: links.pullRequest,
      repositoryPath,
      team,
    });
    if (answer.type === "ok") return { refused: false, reviewer: candidate };
    log(reviewPostMessages.reviewerRefused(candidate.handle, answer.message));
    // It may have worked, so nobody else is asked in the same run.
    if (
      answer.status === 0 ||
      answer.status === rateLimitedStatus ||
      answer.status >= 500
    )
      break;
  }
  if (settledOn) return { refused: false, reviewer: settledOn };
  // A name from the agent that GitHub never accepted could be anyone, so it isn't mentioned.
  return { refused: toAsk.length > 0, reviewer: firstTrusted(toAsk) };
}
