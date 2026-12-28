import { z } from "zod";

import type { GitHubAnswer, GitHubClient } from "~/shell/github/types.js";

type Label = { color: string; description: string; name: string };

export async function ensureLabel({
  github,
  label,
  repositoryPath,
}: {
  github: GitHubClient;
  label: Label;
  repositoryPath: string;
}): Promise<GitHubAnswer<unknown>> {
  const path = `${repositoryPath}/labels`;
  const found = await github.request(z.unknown(), {
    path: `${path}/${encodeURIComponent(label.name)}`,
  });
  if (found.type === "ok" || found.status !== 404) return found;
  const made = await github.request(z.unknown(), {
    body: label,
    method: "POST",
    path,
  });
  const didAnotherRunMakeIt = made.type === "failed" && made.status === 422;
  return didAnotherRunMakeIt ? { data: undefined, type: "ok" } : made;
}
