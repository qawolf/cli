import type { PullRequestRef } from "~/domains/review/pullRequest/types.js";

import type { PostContext } from "./types.js";

export const refOf = ({ clients, links }: PostContext): PullRequestRef => ({
  github: clients.posting,
  number: links.pullRequest,
  repository: links.repository,
});
