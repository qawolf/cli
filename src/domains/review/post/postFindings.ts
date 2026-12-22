import { z } from "zod";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import type { ChangedFile } from "~/core/review/changedFile.js";
import { changedLinesOf } from "~/core/review/changedLines.js";
import { renderFinding } from "~/core/review/render/finding.js";
import { readFindingMarker } from "~/core/review/render/markers.js";
import type { Finding } from "~/core/review/result.js";

import type { FindingFixes } from "./chooseFixes.js";
import type { NewFinding } from "./planFindings.js";
import { required } from "./required.js";
import type { PostContext } from "./types.js";

const reviewSchema = z.object({ id: z.number() });
const commentSchema = z.object({ body: z.string(), id: z.number() });

/** The finding on lines that GitHub takes, or undefined when its line isn't in the diff. */
function placeOnDiff(
  finding: Finding,
  files: readonly ChangedFile[],
): Finding | undefined {
  const lines = changedLinesOf(
    files.find(({ path }) => path === finding.file)?.patch,
  );
  if (!lines.has(finding.line)) return undefined;
  const { startLine, ...onOneLine } = finding;
  if (startLine === undefined || startLine === finding.line) return onOneLine;
  for (let line = startLine; line < finding.line; line += 1)
    if (!lines.has(line)) return onOneLine;
  return finding;
}

type Comment = { body: string; id: string; place: Record<string, unknown> };

/** Tries each comment alone, so one that GitHub refuses doesn't lose the others. */
async function postOneByOne(
  { clients, links, repositoryPath }: PostContext,
  comments: readonly Comment[],
): Promise<Map<string, number>> {
  const posted = new Map<string, number>();
  for (const { body, id, place } of comments) {
    const answer = await clients.posting.request(reviewSchema, {
      body: { ...place, body, commit_id: links.headSha },
      method: "POST",
      path: `${repositoryPath}/pulls/${links.pullRequest}/comments`,
    });
    if (answer.type === "failed" && answer.status === 422) continue;
    posted.set(id, required(answer, "post a finding").id);
  }
  return posted;
}

/** Posts the new findings as one review. Answers the comment of each one that GitHub took. */
export async function postFindings(
  context: PostContext,
  findings: readonly NewFinding[],
  { files, fixes }: { files: readonly ChangedFile[]; fixes: FindingFixes },
): Promise<Map<string, number>> {
  const { abilities, clients, links, log, repositoryPath } = context;
  const comments = findings.flatMap(({ finding, id }): Comment[] => {
    const placed = placeOnDiff(finding, files);
    if (placed === undefined) return [];
    const { file, line, startLine } = placed;
    return [
      {
        body: renderFinding({
          abilities: {
            ...abilities,
            // The question ends in “Reply and I’ll fix it”.
            answersReplies:
              abilities.answersReplies && fixes.onRequest(finding.level),
            fixesBlocking: abilities.fixesBlocking && fixes.now.has(id),
          },
          finding: placed,
          id,
          links,
        }),
        id,
        place: {
          line,
          path: file,
          side: "RIGHT",
          ...(startLine === undefined
            ? {}
            : { start_line: startLine, start_side: "RIGHT" }),
        },
      },
    ];
  });
  if (comments.length === 0) return new Map();

  const reviews = `${repositoryPath}/pulls/${links.pullRequest}/reviews`;
  const review = await clients.posting.request(reviewSchema, {
    body: {
      comments: comments.map(({ body, place }) => ({ ...place, body })),
      commit_id: links.headSha,
      event: "COMMENT",
    },
    method: "POST",
    path: reviews,
  });
  if (review.type === "failed" && review.status === 422) {
    log(reviewPostMessages.lineRefused);
    return postOneByOne(context, comments);
  }
  const { id } = required(review, "post the findings");
  const posted = required(
    await clients.posting.list(commentSchema, {
      path: `${reviews}/${id}/comments`,
    }),
    "list the findings it posted",
  );
  return new Map(
    posted.flatMap((comment) => {
      const findingId = readFindingMarker(comment.body);
      return findingId === undefined ? [] : [[findingId, comment.id]];
    }),
  );
}
