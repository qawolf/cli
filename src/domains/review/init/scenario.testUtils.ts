import { callsOf } from "~/shell/commandContext.testUtils.js";

import { handleReviewInit } from "./index.js";
import { makeScratch } from "./index.testUtils.js";

type Scratch = Awaited<ReturnType<typeof makeScratch>>;

const made: Scratch[] = [];

export const scratch = async (files?: Record<string, string>) => {
  const repository = await makeScratch(files);
  made.push(repository);
  return repository;
};
export const removeScratches = async () => {
  await Promise.all(made.splice(0).map((repository) => repository.remove()));
};

export const init = (
  { ctx, deps }: Scratch,
  options: { agent?: string; model?: string; pr?: boolean } = {},
) => handleReviewInit(ctx, { pr: true, ...options }, deps);

/** Why a run stopped, if it did. */
export const refusal = async (run: ReturnType<typeof init>) =>
  (await run)?.error;

/** What the last run told the person. */
export const said = ({ ctx }: Scratch) =>
  callsOf(ctx.ui.output).at(-1)?.[1] as string;

export const onBranch = (
  { git }: Scratch,
  path: string,
  branch = "qawolf/code-review-setup",
) => git("show", `origin/${branch}:${path}`);

export const checkout = async ({ git }: Scratch) => [
  await git("status", "--porcelain"),
  await git("rev-parse", "HEAD"),
  await git("branch", "--list"),
  await git("worktree", "list"),
];

export async function merge({ git }: Scratch) {
  await git(
    "push",
    "-q",
    "origin",
    "origin/qawolf/code-review-setup:refs/heads/main",
  );
}
