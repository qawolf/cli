import { reviewInitMessages } from "~/core/messages/reviewInit.js";
import { renderPullRequestBody } from "~/core/review/setup/renderPullRequestBody.js";
import type { CommandContext } from "~/shell/commandContext.js";

import { buildPlan, type Plan } from "./buildPlan.js";
import { finishSetup } from "./finishSetup.js";
import { findSetupBranch } from "./findSetupBranch.js";
import type { ReviewInitDeps } from "./index.js";
import { compareLink, openPullRequest } from "./openPullRequest.js";
import { pushSetupCommit } from "./pushSetupCommit.js";
import { fetchBranch, type Repository } from "./readRepository.js";
import { removeDoneSteps } from "./removeDoneSteps.js";
import { report } from "./report.js";
import { commitSource } from "./sources.js";

type PlanOf = Omit<Parameters<typeof buildPlan>[0], "source">;

export async function setUpByPullRequest({
  ctx,
  deps,
  isFinishAsked,
  planOf,
  repository,
}: {
  ctx: CommandContext;
  deps: ReviewInitDeps;
  isFinishAsked: boolean;
  planOf: PlanOf;
  repository: Repository;
}): Promise<void> {
  const { defaultBranch, github } = planOf;
  const planFrom = async (ref: string): Promise<Plan> =>
    buildPlan({
      ...planOf,
      source: await commitSource(deps, repository, ref),
    });

  const finish = (plan: Plan, isMerged: boolean) =>
    finishSetup(ctx, deps, {
      isFinishAsked,
      isGhReady: github.isGhReady,
      isMerged,
      plan,
    });

  const defaultRef = await fetchBranch(deps, repository, defaultBranch);
  const onDefault = await planFrom(defaultRef);
  if (onDefault.writes.length === 0) {
    const message = reviewInitMessages.inPlace;
    report(
      ctx,
      await finish(onDefault, true),
      { message, status: "unchanged" },
      { isMerged: true },
    );
    return;
  }

  const branch = await findSetupBranch({
    deps,
    isGhReady: github.isGhReady,
    repository,
  });
  // An earlier run's branch is the starting point, so edits made on it stay.
  const base = branch.isPushed
    ? await fetchBranch(deps, repository, branch.name)
    : defaultRef;
  const before = branch.isPushed ? await planFrom(base) : onDefault;
  const plan = await finish(before, false);
  const verb = onDefault.isUpdate ? "Update" : "Set up";
  const text = {
    body: renderPullRequestBody({
      ...plan.facts,
      areas: onDefault.facts.areas,
    }),
    title: `${verb} QA Wolf Code Review`,
  };
  if (plan.writes.length === 0) {
    const url =
      branch.url ??
      compareLink({
        branch: branch.name,
        defaultBranch,
        repository: repository.name,
        text,
      });
    // Pushed with no pull request: `gh` can open it now.
    if (!branch.url && github.isGhReady) {
      const opened = await openPullRequest({
        branch,
        defaultBranch,
        deps,
        isGhReady: true,
        repository: repository.name,
        text,
      });
      report(ctx, plan, opened, { isMerged: false });
      return;
    }
    if (branch.url)
      await removeDoneSteps(ctx, deps, {
        after: plan.facts,
        before: before.facts,
        url: branch.url,
      });
    const message = branch.url
      ? reviewInitMessages.alreadyOpen(url)
      : reviewInitMessages.alreadyPushed(branch.name, url);
    report(
      ctx,
      plan,
      { message, status: "unchanged", url },
      { isMerged: false },
    );
    return;
  }

  await pushSetupCommit({
    base,
    branch: branch.name,
    deps,
    fs: ctx.fs,
    message: `chore: ${verb.toLowerCase()} QA Wolf Code Review`,
    repository,
    signals: ctx.signals,
    tempDir: deps.tempDir,
    writes: plan.writes,
  });
  const opened = await openPullRequest({
    branch,
    defaultBranch,
    deps,
    isGhReady: github.isGhReady,
    repository: repository.name,
    text,
  });
  report(ctx, plan, opened, { isMerged: false });
}
