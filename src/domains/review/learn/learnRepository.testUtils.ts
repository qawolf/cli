import { reviewSkillPath } from "~/core/review/names.js";
import { summaryMarker } from "~/core/review/render/markers.js";
import {
  emptyReviewState,
  type LessonState,
  renderStateBlock,
  type ReviewState,
} from "~/core/review/state.js";
import {
  answerObjects,
  type FakeTree,
} from "~/domains/review/pullRequest/fakeTree.testUtils.js";
import {
  type FakeCall,
  makeFakeGitHub,
} from "~/shell/github/fakeGitHub.testUtils.js";

type PullRequest = { branch: string; isFork?: boolean; state: string };
type GraphqlBody = {
  query: string;
  variables: Record<string, unknown> & {
    input?: {
      fileChanges: { additions: { contents: string; path: string }[] };
    };
  };
};

const root = "/repos/acme/shop";
export const summaryOf = (state: Partial<ReviewState>) =>
  `${summaryMarker}\n### Passed\n\n${renderStateBlock({ ...emptyReviewState, ...state })}`;

/** acme/shop, where pull request 9 just closed. It remembers what is written to it. */
export function makeLearnRepository({
  handlers = {},
  skill = "# Review\n",
  state = {},
  taught = [],
  threads = [],
}: {
  handlers?: Parameters<typeof makeFakeGitHub>[0];
  /** Its text, or the files and links that lead to it. */
  skill?: string | FakeTree;
  state?: Partial<ReviewState>;
  /** The lessons of earlier pull requests, numbered from 1. */
  taught?: LessonState[][];
  threads?: object[];
} = {}) {
  const repository = {
    branches: new Set<string>(),
    labels: [] as string[],
    pullRequests: [] as PullRequest[],
    /** Pull requests whose review was started by hand. */
    reviewed: [] as string[],
    skillFiles: [] as string[],
    skillPaths: [] as string[],
    summary: summaryOf(state),
  };

  function graphql({ body }: FakeCall) {
    const { query, variables } = body as GraphqlBody;
    if (query.includes("createCommitOnBranch")) {
      const [file] = variables.input?.fileChanges.additions ?? [];
      repository.skillFiles.push(
        Buffer.from(file?.contents ?? "", "base64").toString(),
      );
      repository.skillPaths.push(file?.path ?? "");
      return { createCommitOnBranch: { commit: { oid: "new" } } };
    }
    if (query.includes("... on Tree")) {
      const file = skill === "" ? {} : { [reviewSkillPath]: skill };
      const tree = typeof skill === "string" ? file : skill;
      return { repository: answerObjects(tree as FakeTree, variables) };
    }
    if (query.includes("reviewThreads"))
      return {
        repository: {
          pullRequest: {
            reviewThreads: {
              nodes: threads,
              pageInfo: { endCursor: "end", hasNextPage: false },
            },
          },
        },
      };
    if (query.includes("labels:"))
      return {
        repository: {
          pullRequests: {
            nodes: taught.map((lessons, index) => ({
              comments: {
                nodes: [
                  {
                    author: { __typename: "Bot", login: "qa-wolf" },
                    body: summaryOf({ lessons }),
                  },
                ],
                pageInfo: { hasNextPage: false },
              },
              number: index + 1,
            })),
            pageInfo: { hasNextPage: false },
          },
        },
      };
    const branches = Object.entries(variables).filter(([key]) =>
      key.startsWith("lesson"),
    );
    return {
      repository: {
        defaultBranchRef: { name: "main", target: { oid: "abc" } },
        ...Object.fromEntries(
          branches.map(([key, branch]) => [
            key,
            {
              nodes: repository.pullRequests
                .filter((one) => one.branch === branch)
                .map(({ isFork = false, state: status }) => ({
                  isCrossRepository: isFork,
                  state: status,
                })),
            },
          ]),
        ),
      },
    };
  }

  const github = makeFakeGitHub({
    [`GET ${root}`]: { body: { default_branch: "main" } },
    [`POST ${root}/actions/workflows/qawolf-code-review.yml/dispatches`]: ({
      body,
    }) => {
      const { inputs, ref } = body as {
        inputs: Record<string, string>;
        ref: string;
      };
      repository.reviewed.push(`${inputs["pull-request"]} on ${ref}`);
      return { status: 204 };
    },
    [`GET ${root}/issues/9/comments`]: () => ({
      body: [
        {
          body: repository.summary,
          id: 90,
          user: { login: "qa-wolf[bot]", type: "Bot" },
        },
      ],
    }),
    [`GET ${root}/issues/9/labels`]: () => ({
      body: repository.labels.map((name) => ({ name })),
    }),
    [`PATCH ${root}/issues/comments/90`]: ({ body }) => {
      repository.summary = (body as { body: string }).body;
      return {};
    },
    [`POST ${root}/git/refs`]: ({ body }) => {
      const branch = (body as { ref: string }).ref.replace("refs/heads/", "");
      if (repository.branches.has(branch))
        return { body: { message: "Reference already exists" }, status: 422 };
      repository.branches.add(branch);
      return { status: 201 };
    },
    [`POST ${root}/issues/9/labels`]: ({ body }) => {
      repository.labels.push(...(body as { labels: string[] }).labels);
      return { body: [] };
    },
    [`POST ${root}/pulls`]: ({ body }) => {
      const { head } = body as { head: string };
      repository.pullRequests.push({ branch: head, state: "OPEN" });
      return {
        body: { html_url: "https://github.com/acme/shop/pull/10", number: 10 },
      };
    },
    "POST /graphql": (call) => ({ body: { data: graphql(call) } }),
    ...handlers,
  });
  return { ...github, repository };
}
