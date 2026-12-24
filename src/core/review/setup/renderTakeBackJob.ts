import { nodeAndCli, postQueue } from "./workflowParts.js";

export const renderTakeBackJob = (cliVersion: string) => `  take-back-approval:
    if: >-
      github.event_name == 'pull_request_target' &&
      (github.event.action == 'synchronize' || github.event.action == 'reopened' ||
      (github.event.action == 'edited' && github.event.changes.base)) &&
      github.event.pull_request.head.repo.full_name == github.repository
    runs-on: ubuntu-latest
    timeout-minutes: 5
    concurrency:
      group: ${postQueue}
      queue: max
    permissions:
      checks: write
      id-token: write
      pull-requests: write
    steps:
${nodeAndCli(cliVersion)}
      - name: Take back an approval that is out of date
        env:
          GH_TOKEN: \${{ github.token }}
          PULL_REQUEST: \${{ github.event.pull_request.number }}
        run: qawolf review take-back --pull-request "$PULL_REQUEST"`;
