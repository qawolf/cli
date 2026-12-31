import { reviewWorkflowFileName } from "~/core/review/names.js";
import { threadResolvedMarkerStart } from "~/core/review/render/markers.js";
import { fixAllMarker, wholeReviewInput } from "~/core/review/task.js";

import { setupNode } from "./actionPins.js";

export const triggers = `on:
  pull_request_target:
    types: [opened, edited, synchronize, reopened, ready_for_review, closed]
  issue_comment:
    types: [created, edited]
  pull_request_review_comment:
    types: [created]
  merge_group:
    types: [checks_requested]
  workflow_dispatch:
    inputs:
      pull-request:
        description: Pull request number
        required: true
        type: string
      comment-id:
        description: A reply to answer
        required: false
        default: ""
        type: string
      queue-commit:
        description: A commit in the merge queue
        required: false
        default: ""
        type: string
      ${wholeReviewInput}:
        description: Review the whole pull request, not only what changed since the last review
        required: false
        default: false
        type: boolean`;

export const isNotOnlyText =
  "(github.event.action != 'edited' || github.event.changes.base)";

/** Forks and drafts are turned away here, so no runner starts for them. */
export const reviewFilter = `      (github.event_name == 'pull_request_target' &&
      github.event.pull_request.head.repo.full_name == github.repository &&
      ${isNotOnlyText} &&
      (github.event.action == 'closed' || !github.event.pull_request.draft)) ||
      (github.event_name == 'workflow_dispatch' && !inputs.queue-commit) ||
      (github.event_name == 'issue_comment' && github.event.issue.pull_request &&
      github.event.sender.type != 'Bot' && github.event.comment.user.type == 'Bot' &&
      contains(github.event.comment.body, '- [x] ${fixAllMarker}'))`;

export const isThreadResolved = `(github.event_name == 'issue_comment' && github.event.action == 'edited' &&
      github.event.sender.type == 'Bot' && github.event.comment.user.type == 'Bot' &&
      contains(github.event.comment.body, '${threadResolvedMarkerStart}'))`;

export const renderStartJob = (
  defaultBranch: string,
) => `  # For a reply and for the merge queue, GitHub runs a copy of this file that the pull request
  # can change. So this job holds one right: to start the default branch's copy.
  start:
    if: >-
      github.event_name == 'merge_group' ||
      (github.event_name == 'pull_request_review_comment' &&
      github.event.comment.in_reply_to_id && github.event.sender.type != 'Bot' &&
      github.event.pull_request.head.repo.full_name == github.repository)
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      actions: write # start the default branch's copy of this workflow
    steps:
      - name: Start the default branch's copy
        env:
          GH_TOKEN: \${{ github.token }}
          REPOSITORY: \${{ github.repository }}
          DEFAULT_BRANCH: ${JSON.stringify(defaultBranch)}
          PULL_REQUEST: \${{ github.event.pull_request.number }}
          COMMENT_ID: \${{ github.event.comment.id }}
          QUEUE_BRANCH: \${{ github.event.merge_group.head_ref }}
          QUEUE_COMMIT: \${{ github.event.merge_group.head_sha }}
        run: |
          if [ -n "$QUEUE_BRANCH" ]; then
            # It ends in pr-<number>-<commit>.
            PULL_REQUEST="\${QUEUE_BRANCH##*/pr-}"
            PULL_REQUEST="\${PULL_REQUEST%%-*}"
          fi
          gh workflow run ${reviewWorkflowFileName} --repo "$REPOSITORY" --ref "$DEFAULT_BRANCH" \\
            -f pull-request="$PULL_REQUEST" -f comment-id="$COMMENT_ID" -f queue-commit="$QUEUE_COMMIT"`;

export const nodeAndCli = (cliVersion: string) => `      - uses: ${setupNode}
        with:
          node-version: "24"
          package-manager-cache: false
      # Installed, not run with npx: npx fails in a repository whose own package has this name.
      - name: Install the QA Wolf CLI
        run: npm install --global @qawolf/cli@${cliVersion}`;

export const postQueue =
  "qawolf-code-review-post-${{ github.event.pull_request.number || github.event.issue.number || inputs.pull-request }}";
