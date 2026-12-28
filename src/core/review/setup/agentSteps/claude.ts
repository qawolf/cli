import { keyProblemOf, renderKeyCheck } from "./keyCheck.js";
import {
  type AgentSteps,
  chosenModel,
  chosenReasoning,
  whenAgentIs,
} from "./types.js";

/** Checked with `claude --help` and runs against a stand-in for the API. */
const claudeVersion = "2.1.354";

/** Without it, \`git log --output=\` writes any file on the runner. */
const sandbox = JSON.stringify({
  sandbox: {
    allowUnsandboxedCommands: false,
    autoAllowBashIfSandboxed: false,
    enabled: true,
    failIfUnavailable: true,
  },
});

export const claudeSteps: AgentSteps = {
  install: `      - name: Install Claude Code
        if: ${whenAgentIs("claude")}
        run: |
          npm install --global @anthropic-ai/claude-code@${claudeVersion}
          # What its sandbox is made of.
          sudo apt-get update -qq
          sudo apt-get install -qq --yes bubblewrap socat
          sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0 || true`,
  keyProblem: keyProblemOf("claude"),
  run: `      - name: Review with Claude Code
        id: claude
        if: ${whenAgentIs("claude")}
        env:
          ANTHROPIC_API_KEY: \${{ secrets.ANTHROPIC_API_KEY }}
          CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1"
          MODEL: ${chosenModel}
          REASONING: ${chosenReasoning}
        run: |
${renderKeyCheck({ agent: "claude", variable: "ANTHROPIC_API_KEY" })}
          folder="$RUNNER_TEMP/qawolf-code-review"
          claude -p --model "$MODEL" \${REASONING:+--effort "$REASONING"} \\
            --permission-mode dontAsk --strict-mcp-config --no-session-persistence \\
            --add-dir "$folder" \\
            --tools "Read,Glob,Grep,Edit,Write,Bash" \\
            --settings '${sandbox}' \\
            --allowedTools "Read,Glob,Grep,Edit(/$folder/**),Bash(git diff:*),Bash(git log:*),Bash(git show:*),Bash(git blame:*)" \\
            --disallowedTools "Read(//proc/**)" WebFetch WebSearch \\
            < "$QAWOLF_PROMPT_FILE"`,
};
