import { z } from "zod";

import { ghTool } from "./github.js";
import { parsed } from "./parsed.js";
import type { Repository } from "./readRepository.js";
import { gitIn, type ToolDeps } from "./tools.js";

const setupBranch = "qawolf/code-review-setup";

export type SetupBranch = {
  name: string;
  /** True when it is already on the remote, and new commits go on top of it. */
  isPushed: boolean;
  /** Its open pull request, when `gh` can tell. */
  url: string | undefined;
};

const pullRequestsSchema = z.array(
  z.object({ state: z.string(), url: z.string() }),
);

const numberOf = (branch: string) =>
  Number(branch.slice(setupBranch.length + 1) || "1");

/**
 * The branch an earlier run pushed, unless its pull request was merged or
 * closed. Then the next run starts a new one rather than rewrite it.
 */
export async function findSetupBranch({
  deps,
  isGhReady,
  repository: { name, remote, root },
}: {
  deps: ToolDeps;
  isGhReady: boolean;
  repository: Repository;
}): Promise<SetupBranch> {
  const heads = await gitIn(
    deps,
    root,
  )(["ls-remote", "--heads", remote, `refs/heads/${setupBranch}*`]);
  const pushed = [...heads.stdout.matchAll(/\trefs\/heads\/(\S+)$/gm)]
    .flatMap(([, branch]) => branch ?? [])
    .filter((branch) => Number.isInteger(numberOf(branch)))
    .toSorted((left, right) => numberOf(left) - numberOf(right));
  const latest = pushed.at(-1);
  if (!latest) return { isPushed: false, name: setupBranch, url: undefined };
  if (!isGhReady) return { isPushed: true, name: latest, url: undefined };

  const listed = await ghTool(deps)(
    ["pr", "list", "--repo", name, "--head", latest, "--state", "all"].concat(
      "--json",
      "state,url",
    ),
  );
  const pullRequests =
    (listed.exitCode === 0
      ? parsed(listed.stdout, pullRequestsSchema)
      : undefined) ?? [];
  const open = pullRequests.find(({ state }) => state === "OPEN");
  if (open || pullRequests.length === 0)
    return { isPushed: true, name: latest, url: open?.url };
  return {
    isPushed: false,
    name: `${setupBranch}-${String(numberOf(latest) + 1)}`,
    url: undefined,
  };
}
