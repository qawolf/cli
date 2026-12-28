import { reviewRequestStarts } from "~/core/review/reviewRequest.js";

import { nodeAndCli } from "./workflowParts.js";

const asksForReview = reviewRequestStarts
  .map((start) => `startsWith(github.event.comment.body, '${start}')`)
  .join(" ||\n      ");

export const renderReviewAgainJob = (cliVersion: string) => `  review-again:
    if: >-
      github.event_name == 'issue_comment' && github.event.action == 'created' &&
      github.event.issue.pull_request && github.event.comment.user.type != 'Bot' &&
      (${asksForReview})
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      actions: write # start the review
      id-token: write # answer as the QA Wolf app
      pull-requests: write # answer the comment
    steps:
${nodeAndCli(cliVersion)}
      - name: Start the review that the comment asks for
        env:
          GH_TOKEN: \${{ github.token }}
        run: qawolf review again`;
