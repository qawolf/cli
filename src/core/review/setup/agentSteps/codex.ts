import { keyProblemOf, renderKeyCheck } from "./keyCheck.js";
import {
  type AgentSteps,
  chosenModel,
  chosenReasoning,
  whenAgentIs,
} from "./types.js";

/** Checked with `codex exec --help` and a run against a stand-in for the API. */
const codexVersion = "0.179.0";

export const codexSteps: AgentSteps = {
  install: `      - name: Install Codex
        if: ${whenAgentIs("codex")}
        run: |
          npm install --global @openai/codex@${codexVersion}
          # Ubuntu blocks the namespaces that the Codex sandbox is made of.
          sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0 || true`,
  // `codex exec` reads CODEX_API_KEY and ignores OPENAI_API_KEY.
  keyProblem: keyProblemOf("codex"),
  run: `      - name: Review with Codex
        id: codex
        if: ${whenAgentIs("codex")}
        env:
          CODEX_API_KEY: \${{ secrets.OPENAI_API_KEY }}
          MODEL: ${chosenModel}
          REASONING: ${chosenReasoning}
        run: |
${renderKeyCheck({ agent: "codex", variable: "CODEX_API_KEY" })}
          folder="$RUNNER_TEMP/qawolf-code-review"
          export CODEX_HOME="$RUNNER_TEMP/codex-home"
          mkdir -p "$CODEX_HOME" "$folder/tmp"
          # Commands read anything, write only the result folder, reach no
          # network and see none of this step's variables.
          cat > "$CODEX_HOME/config.toml" <<TOML
          approval_policy = "never"
          default_permissions = "review"
          web_search = "disabled"
          [permissions.review.filesystem]
          ":root" = "read"
          "$folder" = "write"
          [permissions.review.network]
          enabled = false
          [shell_environment_policy]
          inherit = "core"
          set = { TMPDIR = "$folder/tmp" }
          TOML
          codex exec --ephemeral --model "$MODEL" \${REASONING:+-c "model_reasoning_effort=$REASONING"} - < "$QAWOLF_PROMPT_FILE"`,
};
