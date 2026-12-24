import { type PullRequestFacts } from "~/core/review/setup/renderPullRequestBody.js";
import { renderStepsLeft } from "~/core/review/setup/renderStepsLeft.js";

import { ghTool } from "./github.js";
import type { ToolDeps } from "./tools.js";

const stepsOf = (facts: PullRequestFacts) =>
  renderStepsLeft(facts, { isMerged: false });

export async function removeDoneSteps(
  deps: ToolDeps,
  {
    after,
    before,
    url,
  }: { after: PullRequestFacts; before: PullRequestFacts; url: string },
): Promise<void> {
  const left = stepsOf(after);
  const done = stepsOf(before).filter((step) => !left.includes(step));
  if (done.length === 0) return;
  const gh = ghTool(deps);
  const read = await gh(["pr", "view", url, "--json", "body", "--jq", ".body"]);
  if (read.exitCode !== 0) return;
  const body = read.stdout
    .trimEnd()
    .split(/\r?\n/)
    .flatMap((line) => {
      const step = line.replace(/^\d+\. /, "");
      if (done.includes(step)) return [];
      const position = left.indexOf(step);
      return [position === -1 ? line : `${String(position + 1)}. ${step}`];
    });
  await gh(["pr", "edit", url, "--body-file", "-"], `${body.join("\n")}\n`);
}
