import type { ReviewApp } from "~/core/review/names.js";
import { makeFakeGitHub } from "~/shell/github/fakeGitHub.testUtils.js";
import type { WaitingTime } from "~/shell/github/rateLimit.js";

import { answerCompare, answerStart } from "./fakeCode.testUtils.js";
import { answerHeldRuns } from "./fakeHeldRuns.testUtils.js";
import { answerLabelsAndChecks } from "./fakeLabelsAndChecks.testUtils.js";
import { limitRequests } from "./limitRequests.testUtils.js";
import { answerReads } from "./fakePullRequestReads.testUtils.js";
import {
  type Comment,
  type FakePullRequest,
  root,
} from "./pullRequest.testUtils.js";

type InlineComment = { body: string; line: number; path: string };
type Body = Record<string, unknown> & {
  body: string;
  comments?: InlineComment[];
  event?: string;
  labels?: string[];
  line: number;
  path: string;
  reviewers?: string[];
  team_reviewers?: string[];
};

const refuse = (message: string, status = 422) => ({
  body: { message },
  status,
});

/** The same pull request seen by one of the tokens. An app can't read code or resolve threads. */
export function connect(
  pull: FakePullRequest,
  actor: "github-actions" | "merge-robot" | ReviewApp,
  waitingTime?: WaitingTime,
) {
  const login = `${actor}[bot]`;
  let lastId =
    1000 *
    (1 + pull.comments.length + pull.threads.length + pull.reviews.length);
  const nextId = () => (lastId += 1);
  const handlers: Parameters<typeof makeFakeGitHub>[0] = {};
  const on = (
    route: string,
    run: (
      body: Body,
      query: Record<string, string>,
    ) => { body?: unknown; status?: number },
  ) => {
    handlers[route] = ({ body, query }) => run(body as Body, query);
  };
  const allowReplies = (id: number) => {
    on(`POST ${root}/pulls/12/comments/${id}/replies`, (reply) => {
      if (pull.refusesReplies) return refuse("Not Found", 404);
      const posted = { body: reply.body, id: nextId(), login };
      pull.threads.find((thread) => thread.id === id)?.replies.push(posted);
      return { body: { id: posted.id }, status: 201 };
    });
    on(`POST ${root}/pulls/comments/${id}/reactions`, (reaction) => {
      if (pull.refusesReactions) return refuse("Not accessible", 403);
      const content = String(reaction["content"]);
      pull.reactions.push({ by: login, comment: id, content });
      return { status: 201 };
    });
  };
  pull.threads.forEach(({ id }) => allowReplies(id));
  const addThread = ({ body, line, path }: InlineComment, review?: number) => {
    const id = nextId();
    pull.threads.push({
      body,
      file: path,
      id,
      isResolved: false,
      line,
      login,
      replies: [],
      ...(review ? { review } : {}),
    });
    allowReplies(id);
    return id;
  };
  answerReads(pull, handlers, actor);

  on(`POST ${root}/pulls/12/reviews`, ({ body, comments = [], event }) => {
    if (event === "APPROVE" && pull.refusesApprovalBy.includes(login))
      return refuse(
        "GitHub Actions is not permitted to approve pull requests.",
        pull.approvalRefusal,
      );
    if (comments.some(({ line }) => pull.refusedLines.includes(line)))
      return refuse("Line could not be resolved");
    const id = nextId();
    const state = event === "APPROVE" ? "APPROVED" : "COMMENTED";
    pull.reviews.push({
      body: body ?? "",
      commit: pull.head,
      id,
      login,
      state,
    });
    if (event === "APPROVE" && pull.losesApprovalAnswer)
      return refuse("Bad Gateway", 502);
    comments.forEach((comment) => addThread(comment, id));
    handlers[`GET ${root}/pulls/12/reviews/${id}/comments`] = () => ({
      body: pull.threads.filter(({ review }) => review === id),
    });
    return { body: { id } };
  });
  on(`POST ${root}/pulls/12/comments`, (comment) =>
    pull.refusedLines.includes(comment.line)
      ? refuse("Line could not be resolved")
      : { body: { id: addThread(comment) }, status: 201 },
  );
  for (const review of pull.reviews)
    on(`PUT ${root}/pulls/12/reviews/${review.id}/dismissals`, () => {
      if (pull.refusesDismissal || pull.refusesDismissalBy.includes(login))
        return refuse("Must have write access", 403);
      review.state = "DISMISSED";
      return {};
    });
  const urlOf = (id: number) =>
    `https://github.com/acme/shop/pull/12#issuecomment-${id}`;
  const allowEdits = (comment: Comment) =>
    on(`PATCH ${root}/issues/comments/${comment.id}`, ({ body }) => {
      comment.body = body;
      return { body: { html_url: urlOf(comment.id), id: comment.id } };
    });
  pull.comments.forEach(allowEdits);
  on(`POST ${root}/issues/12/comments`, ({ body }) => {
    const comment = { body, id: nextId(), login };
    pull.comments.push(comment);
    allowEdits(comment);
    pull.onSummary();
    return {
      body: { html_url: urlOf(comment.id), id: comment.id },
      status: 201,
    };
  });
  on(
    `POST ${root}/pulls/12/requested_reviewers`,
    ({ reviewers, team_reviewers: teams }) => {
      const handle = reviewers?.[0] ?? `acme/${teams?.[0] ?? ""}`;
      if (pull.refusesReviewers.includes(handle))
        return refuse("Reviews may only be requested from collaborators.");
      pull.requested.push(handle);
      pull.requestEvents.push({ by: login, handle });
      return { status: 201 };
    },
  );
  answerLabelsAndChecks(pull, on, { actor, nextId });
  if (actor === "github-actions") {
    answerCompare(pull, on);
    answerStart(pull, on);
    answerHeldRuns(pull, on);
  }
  return makeFakeGitHub(limitRequests(pull, handlers), {
    onWait: () => pull.onWait(),
    waitingTime,
  });
}
