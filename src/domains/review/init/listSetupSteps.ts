import { reviewInitMessages } from "~/core/messages/reviewInit.js";
import type { PullRequestFacts } from "~/core/review/setup/renderPullRequestBody.js";
import { renderRequiredCheck } from "~/core/review/setup/renderRequiredCheck.js";

import { ghTool } from "./github.js";
import type { ReviewInitDeps } from "./index.js";
import { withoutCredentials } from "./tools.js";

export type SetupStep = {
  id: string;
  needs?: string;
  needsTerminal: boolean;
  question: string;
  run: () => Promise<string | undefined>;
};

export function listSetupSteps(
  deps: ReviewInitDeps,
  facts: PullRequestFacts,
  { isMerged }: { isMerged: boolean },
): SetupStep[] {
  const { app, defaultBranch, environment, repository } = facts;
  const gh = async (args: string[], input?: object | string) => {
    const text = typeof input === "object" ? JSON.stringify(input) : input;
    const answer = await ghTool(deps)(
      text === undefined ? args : [...args, "--input", "-"],
      text,
    );
    return answer.exitCode === 0
      ? undefined
      : withoutCredentials(answer.stderr || answer.stdout);
  };
  const api = (method: string, path = "") => [
    "api",
    "-X",
    method,
    `repos/${repository}${path}`,
  ];
  const steps: SetupStep[] = [];

  if (environment !== undefined && !facts.isEnvironmentThere)
    steps.push({
      id: "environment",
      needsTerminal: false,
      question: reviewInitMessages.askEnvironment(environment, defaultBranch),
      run: async () => {
        const path = `/environments/${environment}`;
        const policy = {
          custom_branch_policies: true,
          protected_branches: false,
        };
        const isMissing =
          (await gh(["api", `repos/${repository}${path}`])) !== undefined;
        const problem = isMissing
          ? await gh(api("PUT", path), { deployment_branch_policy: policy })
          : undefined;
        return (
          problem ??
          gh(api("POST", `${path}/deployment-branch-policies`), {
            name: defaultBranch,
            type: "branch",
          })
        );
      },
    });

  if (facts.isSecretListRead)
    for (const name of facts.missingSecrets)
      steps.push({
        id: name,
        ...(steps.some(({ id }) => id === "environment")
          ? { needs: "environment" }
          : {}),
        needsTerminal: true,
        question: reviewInitMessages.askSecret(name),
        run: async () => {
          const place = environment === undefined ? [] : ["--env", environment];
          const exitCode = await deps.spawnAttached(
            "gh",
            ["secret", "set", name, "--repo", repository, ...place],
            { platform: deps.platform },
          );
          return exitCode === 0
            ? undefined
            : reviewInitMessages.secretNotSet(name);
        },
      });

  const mayMerge = facts.autoMerge === "fast" || facts.autoMerge === "all";
  if (mayMerge && !facts.isAutoMergeAllowed)
    steps.push({
      id: "auto-merge",
      needsTerminal: false,
      question: reviewInitMessages.askAutoMerge(repository),
      run: () => gh(api("PATCH"), { allow_auto_merge: true }),
    });

  if (isMerged && !facts.isCheckRequired)
    steps.push({
      id: "required-check",
      needsTerminal: false,
      question: reviewInitMessages.askRequiredCheck(defaultBranch),
      run: () => gh(api("POST", "/rulesets"), renderRequiredCheck(app)),
    });
  return steps;
}
