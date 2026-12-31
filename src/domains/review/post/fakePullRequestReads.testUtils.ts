import {
  isReviewApp,
  type ReviewApp,
  reviewSkillPath,
} from "~/core/review/names.js";
import { answerObjects } from "~/domains/review/pullRequest/fakeTree.testUtils.js";
import type { makeFakeGitHub } from "~/shell/github/fakeGitHub.testUtils.js";

import { answerAutoMerge } from "./fakeAutoMerge.testUtils.js";
import { answerCode, answerFolders } from "./fakeCode.testUtils.js";
import {
  type FakePullRequest,
  queueCommit,
  root,
} from "./pullRequest.testUtils.js";

const typeOf = (login: string) => (login.endsWith("[bot]") ? "Bot" : "User");
const userOf = (login: string) => ({ login, type: typeOf(login) });
const noAccess = {
  body: { message: "Resource not accessible by integration" },
  status: 403,
};

/** GraphQL leaves `[bot]` out of a bot's login. */
const authorOf = (login: string) => ({
  __typename: typeOf(login),
  login: login.replace("[bot]", ""),
});

function answerGraphql(pull: FakePullRequest, body: unknown, actor: string) {
  const canWriteCode = !isReviewApp(actor);
  const autoMerge = canWriteCode
    ? answerAutoMerge(pull, body, actor)
    : undefined;
  if (autoMerge !== undefined) return autoMerge;
  const { query, variables } = body as {
    query: string;
    variables: Record<string, unknown> & { threadId?: string };
  };
  if (query.includes("createCommitOnBranch") || query.includes("isBinary"))
    return canWriteCode ? answerCode(pull, body) : noAccess;
  if (variables["before0"] !== undefined)
    return canWriteCode ? answerFolders(pull, variables) : noAccess;
  if (query.includes("... on Tree")) {
    if (!canWriteCode) return noAccess;
    const skill = pull.skill === "" ? {} : { [reviewSkillPath]: pull.skill };
    const objects = answerObjects({ ...skill, ...pull.tree }, variables);
    return { body: { data: { repository: objects } } };
  }
  if (query.startsWith("mutation")) {
    if (!canWriteCode) return { body: { data: {}, errors: [noAccess.body] } };
    const thread = pull.threads.find(
      ({ id }) => variables.threadId === `T${id}`,
    );
    if (thread) thread.isResolved = !query.includes("unresolveReviewThread");
    return { body: { data: {} } };
  }
  if (query.includes("mergeQueueEntry")) {
    const headCommit = { oid: pull.queueCommit };
    const mergeQueueEntry = pull.queueCommit ? { headCommit } : undefined;
    return {
      body: { data: { repository: { pullRequest: { mergeQueueEntry } } } },
    };
  }
  if (pull.refusesThreadReads)
    return { body: { message: "Not Found" }, status: 404 };
  const nodes = pull.threads.map((thread) => ({
    comments: {
      nodes: [thread, ...thread.replies].map(({ body: text, id, login }) => ({
        author: authorOf(login),
        body: text,
        createdAt: "2026-12-22T00:00:00Z",
        fullDatabaseId: String(id),
      })),
    },
    id: `T${thread.id}`,
    isResolved: thread.isResolved,
    line: thread.line,
    path: thread.file,
  }));
  const reviewThreads = {
    nodes,
    pageInfo: { endCursor: "end", hasNextPage: false },
  };
  return { body: { data: { repository: { pullRequest: { reviewThreads } } } } };
}

export function answerReads(
  pull: FakePullRequest,
  handlers: Parameters<typeof makeFakeGitHub>[0],
  actor: "github-actions" | "merge-robot" | ReviewApp,
): void {
  const canReadCode = !isReviewApp(actor);
  handlers[`GET ${root}/rules/branches/main`] = () => ({
    body: [
      {
        parameters: {
          required_status_checks: pull.requiredChecks.map((context) => ({
            context,
          })),
        },
        type: "required_status_checks",
      },
    ],
  });
  handlers[`GET ${root}/pulls/12`] = () => ({
    body: {
      additions: 2,
      base: { ref: pull.base, sha: "base" },
      deletions: 0,
      draft: pull.isDraft,
      head: {
        ref: "fix",
        repo: { full_name: pull.headRepository },
        sha: pull.head,
      },
      labels: [],
      merged: false,
      number: 12,
      requested_reviewers: pull.requested
        .filter((one) => !one.includes("/"))
        .map(userOf),
      requested_teams: pull.requested
        .filter((one) => one.includes("/"))
        .map((one) => ({ slug: one.split("/")[1] })),
      state: pull.state,
      title: "Save results once",
      user: userOf(pull.author),
    },
  });
  handlers[`GET ${root}/pulls/12/files`] = () => ({
    body: pull.files.map((file) => ({ additions: 2, deletions: 0, ...file })),
  });
  for (const login of ["casey", "riley", "runs-owner", "stranger"])
    handlers[`GET ${root}/collaborators/${login}/permission`] = () => ({
      body: { permission: login === "stranger" ? "read" : "write" },
    });
  handlers[`GET ${root}/pulls/12/reviews`] = () => ({
    body: pull.reviews.map(({ body, commit, id, login, state }) => ({
      body,
      commit_id: commit,
      id,
      state,
      user: userOf(login),
    })),
  });
  handlers[`GET ${root}/issues/12/comments`] = () => ({
    body: pull.comments.map(({ body, id, login }) => ({
      body,
      id,
      user: userOf(login),
    })),
  });
  handlers[`GET ${root}/issues/12/events`] = () => ({
    body: pull.requestEvents.map(({ by, handle }) => {
      const [name, team] = handle.split("/");
      return {
        actor: userOf(by),
        event: "review_requested",
        ...(team === undefined
          ? { requested_reviewer: userOf(name ?? "") }
          : { requested_team: { slug: team } }),
      };
    }),
  });
  handlers[`GET ${root}/issues/12/labels`] = () => ({
    body: pull.labels.map((name) => ({ name })),
  });
  for (const name of ["fast lane", "slow lane"])
    handlers[`GET ${root}/labels/${encodeURIComponent(name)}`] = () =>
      pull.repositoryLabels.includes(name)
        ? { body: { name } }
        : { body: { message: "Not Found" }, status: 404 };
  for (const commit of [pull.head, queueCommit])
    handlers[`GET ${root}/commits/${commit}/check-runs`] = () => ({
      body: {
        check_runs: pull.checks
          .filter((check) => check.commit === commit)
          .map(({ app, body, id }) => ({ ...body, app: { slug: app }, id })),
      },
    });
  handlers[`GET ${root}/contents/.github/CODEOWNERS`] = () => {
    if (!canReadCode) return noAccess;
    return pull.codeowners === ""
      ? { body: { message: "Not Found" }, status: 404 }
      : { body: { content: Buffer.from(pull.codeowners).toString("base64") } };
  };
  handlers[`GET ${root}/commits`] = () =>
    canReadCode
      ? {
          body: pull.history.map((login, index) => ({
            author: userOf(login),
            commit: { committer: { date: `2026-12-${20 - index}` } },
          })),
        }
      : noAccess;
  handlers["POST /graphql"] = ({ body }) => answerGraphql(pull, body, actor);
}
