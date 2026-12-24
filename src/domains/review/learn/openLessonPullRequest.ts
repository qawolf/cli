import { z } from "zod";

import type { Lesson } from "~/core/review/learn/lessons.js";
import {
  lessonBody,
  lessonBranchOf,
  lessonTitle,
} from "~/core/review/learn/lessonPullRequest.js";
import { commitOnBranch } from "~/domains/review/fix/commitOnBranch.js";
import { startReview } from "~/domains/review/fix/startReview.js";
import type { GitHubClient } from "~/shell/github/types.js";

import type { DefaultBranch } from "./readSettledLessons.js";

export type LessonOutcome =
  | { check: string; compareUrl: string; reason: string; type: "branch-ready" }
  | { check: string; reason: string; type: "failed" }
  | {
      check: string;
      /** Why the review of it didn't start. */
      notReviewed?: { message: string; pullRequest: number; status: number };
      type: "opened";
      url: string;
    }
  /** 5 others are open. A later run opens it. */
  | { check: string; type: "waiting" };

type Input = {
  defaultBranch: DefaultBranch;
  lesson: Lesson;
  repository: string;
  /** Opens the pull request. */
  reviewGitHub: GitHubClient;
  /** The skill file with the rule in it. */
  skill: { content: string; path: string };
  /** The only one that can write code. */
  workflowGitHub: GitHubClient;
};

/** Leaves alone a branch that has commits: an earlier run or a person made them. */
async function pushRule({
  defaultBranch: { commit },
  lesson,
  repository,
  skill,
  workflowGitHub: github,
}: Input): Promise<string | undefined> {
  const branch = lessonBranchOf(lesson);
  const refs = `/repos/${repository}/git/refs`;
  const created = await github.request(z.unknown(), {
    body: { ref: `refs/heads/${branch}`, sha: commit },
    method: "POST",
    path: refs,
  });
  if (created.type === "failed") {
    const compared = await github.request(z.object({ ahead_by: z.number() }), {
      path: `/repos/${repository}/compare/${encodeURIComponent(`${commit}...${branch}`)}`,
    });
    if (compared.type === "failed") return created.message;
    if (compared.data.ahead_by > 0) return undefined;
    const moved = await github.request(z.unknown(), {
      body: { force: false, sha: commit },
      method: "PATCH",
      path: `${refs}/heads/${branch}`,
    });
    if (moved.type === "failed") return moved.message;
  }
  const committed = await commitOnBranch({
    branch,
    expectedHead: commit,
    files: [skill],
    github,
    message: {
      body: `Learned from ${lesson.taughtBy.map(({ pullRequest }) => `#${String(pullRequest)}`).join(", ")}.`,
      headline: lessonTitle(lesson),
    },
    repository,
  });
  return committed.type === "failed" ? committed.message : undefined;
}

export async function openLessonPullRequest(
  input: Input,
): Promise<LessonOutcome> {
  const { defaultBranch, lesson, repository, reviewGitHub, workflowGitHub } =
    input;
  const { check } = lesson;
  const problem = await pushRule(input);
  if (problem !== undefined)
    return {
      check,
      reason: `GitHub didn't take the change to the review skill: ${problem}`,
      type: "failed",
    };
  const branch = lessonBranchOf(lesson);
  const opened = await reviewGitHub.request(
    z.object({ html_url: z.string(), number: z.number() }),
    {
      body: {
        base: defaultBranch.name,
        body: lessonBody(lesson),
        head: branch,
        title: lessonTitle(lesson),
      },
      method: "POST",
      path: `/repos/${repository}/pulls`,
    },
  );
  if (opened.type === "ok") {
    const { html_url: url, number: pullRequest } = opened.data;
    // GitHub starts the review of one that the app opened by itself.
    const started =
      reviewGitHub === workflowGitHub
        ? await startReview({ github: workflowGitHub, pullRequest, repository })
        : opened;
    return {
      check,
      ...(started.type === "failed"
        ? {
            notReviewed: {
              message: started.message,
              pullRequest,
              status: started.status,
            },
          }
        : {}),
      type: "opened",
      url,
    };
  }
  const base = defaultBranch.name.split("/").map(encodeURIComponent).join("/");
  return {
    check,
    compareUrl: `https://github.com/${repository}/compare/${base}...${branch}?expand=1`,
    reason: opened.message,
    type: "branch-ready",
  };
}
