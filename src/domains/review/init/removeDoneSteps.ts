import { reviewInitMessages } from "~/core/messages/reviewInit.js";
import { agentFacts } from "~/core/review/setup/agents.js";
import { type PullRequestFacts } from "~/core/review/setup/renderPullRequestBody.js";
import { renderStepsLeft } from "~/core/review/setup/renderStepsLeft.js";
import type { CommandContext } from "~/shell/commandContext.js";

import { ghTool } from "./github.js";
import type { ToolDeps } from "./tools.js";

const stepsOf = (facts: PullRequestFacts) =>
  renderStepsLeft(facts, { isMerged: false });

const withNothingDone = (facts: PullRequestFacts): PullRequestFacts => ({
  ...facts,
  canActionsApprove: false,
  canAppApprove: false,
  hasMergeToken: false,
  isAutoMergeAllowed: false,
  isCheckRequired: false,
  isEnvironmentThere: false,
  missingSecrets: [
    ...new Set([...facts.missingSecrets, agentFacts[facts.agent].secret]),
  ],
});

export async function removeDoneSteps(
  ctx: CommandContext,
  deps: ToolDeps,
  {
    after,
    before,
    url,
  }: { after: PullRequestFacts; before: PullRequestFacts; url: string },
): Promise<void> {
  const left = stepsOf(after);
  const done = stepsOf(withNothingDone(before)).filter(
    (step) => !left.includes(step),
  );
  const gh = ghTool(deps);
  const read = await gh(["pr", "view", url, "--json", "body", "--jq", ".body"]);
  const lines = read.stdout.trimEnd().split(/\r?\n/);
  const body = lines.flatMap((line) => {
    const step = line.replace(/^\d+\. /, "");
    if (done.includes(step)) return [];
    const position = left.indexOf(step);
    return [position === -1 ? line : `${String(position + 1)}. ${step}`];
  });
  if (read.exitCode === 0 && body.length === lines.length) return;
  const saved =
    read.exitCode === 0
      ? await gh(
          ["pr", "edit", url, "--body-file", "-"],
          `${body.join("\n")}\n`,
        )
      : read;
  if (saved.exitCode !== 0)
    ctx.ui.warn(reviewInitMessages.listNotUpdated(saved.stderr.trim()));
}
