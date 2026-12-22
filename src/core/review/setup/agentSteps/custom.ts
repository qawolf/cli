import { reviewWorkflowPath } from "~/core/review/names.js";

import type { AgentSteps } from "./types.js";

export function customSteps(): AgentSteps {
  return {
    install: `      # Install your agent here, before its key is set. Pin its version.`,
    run: `      - name: Review with your agent
        if: steps.prepare.outputs.run == 'true'
        env:
          AGENT_API_KEY: \${{ secrets.AGENT_API_KEY }}
        run: |
          # Your command goes here. It reads the prompt in $QAWOLF_PROMPT_FILE and
          # writes its answer to $QAWOLF_RESULT_FILE.
          echo "Put your agent's command in this step of ${reviewWorkflowPath}." >&2
          exit 1`,
  };
}
