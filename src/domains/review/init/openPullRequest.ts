import { reviewInitMessages } from "~/core/messages/reviewInit.js";

import type { SetupBranch } from "./findSetupBranch.js";
import { ghTool } from "./github.js";
import { type ToolDeps, withoutCredentials } from "./tools.js";

export type PullRequestText = { title: string; body: string };

/** The page where GitHub opens a pull request, filled in already. */
export function compareLink({
  branch,
  defaultBranch,
  repository,
  text,
}: {
  branch: string;
  defaultBranch: string;
  repository: string;
  text: PullRequestText;
}): string {
  const query = new URLSearchParams({
    body: text.body,
    quick_pull: "1",
    title: text.title,
  });
  return `https://github.com/${repository}/compare/${encodeURI(defaultBranch)}...${branch}?${query.toString()}`;
}

export type Opened = {
  status: "opened" | "updated" | "pushed";
  message: string;
  url: string;
};

export async function openPullRequest({
  branch,
  defaultBranch,
  deps,
  isGhReady,
  repository,
  text,
}: {
  branch: SetupBranch;
  defaultBranch: string;
  deps: ToolDeps;
  isGhReady: boolean;
  repository: string;
  text: PullRequestText;
}): Promise<Opened> {
  const link = compareLink({
    branch: branch.name,
    defaultBranch,
    repository,
    text,
  });
  const byHand = {
    message: reviewInitMessages.pushed(branch.name, link),
    status: "pushed" as const,
    url: link,
  };
  if (!isGhReady) return byHand;

  const { url } = branch;
  const answer = await ghTool(deps)(
    url
      ? ["pr", "edit", url, "--body-file", "-"]
      : ["pr", "create", "--repo", repository, "--base", defaultBranch].concat([
          "--head",
          branch.name,
          "--title",
          text.title,
          "--body-file",
          "-",
        ]),
    text.body,
  );
  if (answer.exitCode !== 0) {
    const reason = reviewInitMessages.noPullRequest(
      withoutCredentials(answer.stderr),
    );
    return { ...byHand, message: `${reason}\n${byHand.message}` };
  }
  if (url)
    return { message: reviewInitMessages.updated(url), status: "updated", url };
  const created = /https:\/\/\S+\/pull\/\d+/.exec(answer.stdout)?.[0] ?? link;
  return {
    message: reviewInitMessages.opened(created),
    status: "opened",
    url: created,
  };
}
