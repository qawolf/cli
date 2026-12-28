import { keyProblemOf, renderKeyCheck } from "./keyCheck.js";
import { type AgentSteps, chosenModel, whenAgentIs } from "./types.js";

/**
 * Cursor's CLI is not on npm. The version and checksum are the ones Homebrew's
 * `cursor-cli` cask pins.
 */
const cursorVersion = "2026.12.15-99da7c2";
const cursorSha256 =
  "af67770ce88e20bd9271acf9f72f2b734aa8a1b4d2d3b557691358ced1c46343";

export const cursorSteps: AgentSteps = {
  install: `      - name: Install Cursor
        if: ${whenAgentIs("cursor")}
        run: |
          archive="$RUNNER_TEMP/cursor.tar.gz"
          curl -fsSL --retry 3 -o "$archive" https://downloads.cursor.com/lab/${cursorVersion}/linux/x64/agent-cli-package.tar.gz
          echo "${cursorSha256}  $archive" | sha256sum --check
          mkdir -p "$RUNNER_TEMP/cursor"
          tar -xzf "$archive" -C "$RUNNER_TEMP/cursor" --strip-components=1
          echo "$RUNNER_TEMP/cursor" >> "$GITHUB_PATH"`,
  keyProblem: keyProblemOf("cursor"),
  run: `      - name: Review with Cursor
        id: cursor
        if: ${whenAgentIs("cursor")}
        env:
          CURSOR_API_KEY: \${{ secrets.CURSOR_API_KEY }}
          MODEL: ${chosenModel}
        run: |
${renderKeyCheck({ agent: "cursor", variable: "CURSOR_API_KEY" })}
          cursor-agent -p --force --trust --model "$MODEL" "Follow the instructions in $QAWOLF_PROMPT_FILE"`,
};
