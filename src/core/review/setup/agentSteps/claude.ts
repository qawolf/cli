import type { AgentSteps } from "./types.js";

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

export function claudeSteps(model: string): AgentSteps {
  return {
    install: `      - name: Install Claude Code
        run: |
          npm install --global @anthropic-ai/claude-code@${claudeVersion}
          # What its sandbox is made of.
          sudo apt-get update -qq
          sudo apt-get install -qq --yes bubblewrap socat
          sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0 || true`,
    run: `      - name: Review with Claude Code
        if: steps.prepare.outputs.run == 'true'
        env:
          ANTHROPIC_API_KEY: \${{ secrets.ANTHROPIC_API_KEY }}
          CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1"
          MODEL: ${model}
        run: |
          : "\${ANTHROPIC_API_KEY:?Add the ANTHROPIC_API_KEY secret to this repository.}"
          folder="$RUNNER_TEMP/qawolf-code-review"
          claude -p --model "$MODEL" \\
            --permission-mode dontAsk --strict-mcp-config --no-session-persistence \\
            --add-dir "$folder" \\
            --settings '${sandbox}' \\
            --allowedTools "Read,Glob,Grep,Edit(/$folder/**),Bash(git diff:*),Bash(git log:*),Bash(git show:*),Bash(git blame:*)" \\
            --disallowedTools "Read(//proc/**)" WebFetch WebSearch \\
            < "$QAWOLF_PROMPT_FILE"`,
  };
}
