import { lessonBranchPrefix, mergeTokenName } from "~/core/review/names.js";

import type { ReviewAgent } from "./agents.js";
import type { AgentSteps } from "./agentSteps/types.js";
import {
  checkout,
  downloadArtifact,
  setupNode,
  uploadArtifact,
} from "./actionPins.js";

const resultPath = "${{ runner.temp }}/qawolf-code-review";

const nodeAndCli = (cliVersion: string) => `      - uses: ${setupNode}
        with:
          node-version: "24"
          package-manager-cache: false
      # Installed, not run with npx: npx fails in a repository whose own package has this name.
      - name: Install the QA Wolf CLI
        run: npm install --global @qawolf/cli@${cliVersion}`;

export function renderReviewJob({
  agents,
  cliVersion,
  defaultBranch,
  fallback,
  filter,
}: {
  agents: readonly AgentSteps[];
  cliVersion: string;
  defaultBranch: string;
  fallback: { agent: ReviewAgent; model: string };
  /** The job's `if`. */
  filter: string;
}): string {
  return `  # Has the agent's key and can't write to GitHub.
  review:
    if: >-
${filter}
    runs-on: ubuntu-latest
    timeout-minutes: 30
    # A newer commit replaces the review of the older one. Other runs have a group to themselves.
    concurrency:
      group: >-
        qawolf-code-review-\${{
        ((github.event_name == 'pull_request_target' && github.event.action != 'closed') ||
        (github.event_name == 'workflow_dispatch' && !inputs.comment-id))
        && format('pull-request-{0}', github.event.pull_request.number || inputs.pull-request)
        || format('run-{0}', github.run_id) }}
      cancel-in-progress: true
    permissions:
      contents: read
      pull-requests: read
    outputs:
      head-sha: \${{ steps.prepare.outputs.head-sha }}
      run: \${{ steps.prepare.outputs.run }}
    steps:
      # The default branch, so the agent's instructions are ones that were reviewed.
      - uses: ${checkout}
        with:
          ref: ${JSON.stringify(defaultBranch)}
          persist-credentials: false
${nodeAndCli(cliVersion)}
      - name: Collect the pull request
        id: prepare
        env:
          GH_TOKEN: \${{ github.token }}
        run: qawolf review prepare --coding-agent ${fallback.agent} --model ${fallback.model}
${agents.map(({ install }) => install).join("\n")}
${agents.map(({ run }) => run).join("\n")}
      - name: Keep the result
        if: steps.prepare.outputs.run == 'true'
        uses: ${uploadArtifact}
        with:
          name: qawolf-code-review
          path: ${resultPath}/result.json
          if-no-files-found: error
          overwrite: true`;
}

const postQueue =
  "qawolf-code-review-post-${{ github.event.pull_request.number || github.event.issue.number || inputs.pull-request }}";

export const renderTakeBackJob = (cliVersion: string) => `  take-back-approval:
    if: >-
      github.event_name == 'pull_request_target' &&
      (github.event.action == 'synchronize' || github.event.action == 'reopened') &&
      github.event.pull_request.head.repo.full_name == github.repository
    runs-on: ubuntu-latest
    timeout-minutes: 5
    concurrency:
      group: ${postQueue}
      queue: max
    permissions:
      id-token: write
      pull-requests: write
    steps:
${nodeAndCli(cliVersion)}
      - name: Take back the approval of an older commit
        env:
          GH_TOKEN: \${{ github.token }}
          PULL_REQUEST: \${{ github.event.pull_request.number }}
        run: qawolf review take-back --pull-request "$PULL_REQUEST"`;

export function renderPostJob({
  approve,
  cliVersion,
}: {
  approve: boolean;
  cliVersion: string;
}): string {
  const noApprove = approve ? "" : " --no-approve";
  return `  # Has no agent and no agent key. It trusts nothing from the review job but the result file.
  post:
    needs: review
    # A failed review is posted as "Not reviewed". The merge queue has nothing to review, and
    # a rule the team decided on makes room for the next one.
    if: >-
      !cancelled() && (inputs.queue-commit || needs.review.result == 'failure' ||
      (needs.review.result == 'success' && (needs.review.outputs.run == 'true' ||
      (github.event.action == 'closed' &&
      startsWith(github.event.pull_request.head.ref, '${lessonBranchPrefix}')))))
    runs-on: ubuntu-latest
    timeout-minutes: 10
    # One at a time for a pull request, and none is dropped: each reads what the last one wrote.
    concurrency:
      group: ${postQueue}
      queue: max
    permissions:
      actions: write # after pushing a fix: start this workflow again, and the CI GitHub holds
      checks: write # the QA Wolf Code Review check
      contents: write # push fixes; the QA Wolf app can't
      id-token: write # ask for the QA Wolf app's token
      issues: write # the lane label
      pull-requests: write # the comments and the approval
    steps:
${nodeAndCli(cliVersion)}
      - name: Fetch the result
        if: needs.review.result == 'success' && needs.review.outputs.run == 'true'
        uses: ${downloadArtifact}
        with:
          name: qawolf-code-review
          path: ${resultPath}
      - name: Post the review
        env:
          GH_TOKEN: \${{ github.token }}
          ${mergeTokenName}: \${{ secrets.${mergeTokenName} }}
          HEAD_SHA: \${{ needs.review.outputs.head-sha || github.event.pull_request.head.sha }}
        run: qawolf review post --result "$RUNNER_TEMP/qawolf-code-review/result.json" --head-sha "$HEAD_SHA"${noApprove}`;
}
