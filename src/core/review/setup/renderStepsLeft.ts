import { listSome } from "~/core/review/listSome.js";
import {
  mergeTokenName,
  reviewAppNames,
  reviewCheckName,
} from "~/core/review/names.js";

import type { PullRequestFacts } from "./renderPullRequestBody.js";

const appUrl = "https://github.com/apps/qa-wolf";
const codeAppUrl = "https://github.com/apps/qa-wolf-code";
const policyUrl =
  "https://github.blog/changelog/2026-11-02-pull_request_target-blocked-by-default-december-2";

function tokenUrl(repository: string): string {
  const [owner = ""] = repository.split("/");
  const filledIn = new URLSearchParams({
    name: "QA Wolf Code Review merges",
    target_name: owner,
    expires_in: "365",
    contents: "write",
    pull_requests: "write",
  });
  return `https://github.com/settings/personal-access-tokens/new?${filledIn.toString()}`;
}

function mergeSteps({
  autoMerge,
  hasMergeToken,
  isAutoMergeAllowed,
  repository,
  workflowsAfterMerge,
}: PullRequestFacts): string[] {
  if (autoMerge === "off" || autoMerge === "unknown") return [];
  return [
    ...(isAutoMergeAllowed
      ? []
      : [
          "Turn on **Allow auto-merge** (Settings → General), so Fast lane pull requests merge by themselves. While it is off, a person merges.",
        ]),
    ...(hasMergeToken || workflowsAfterMerge.length === 0
      ? []
      : [
          `Let the review merge without skipping your workflows. GitHub starts none after a merge by the review's own token, so ${listSome(workflowsAfterMerge)} would not run. [Make a token](${tokenUrl(repository)}): the page is filled in, so choose only this repository under **Repository access** and generate it. Then run \`gh secret set ${mergeTokenName} --repo ${repository}\` and paste it. It lasts a year. Without it, the author turns on auto-merge.`,
        ]),
  ];
}

/** Only the steps that are really left, in the order they work. */
export function renderStepsLeft(
  facts: PullRequestFacts,
  { isMerged }: { isMerged: boolean },
): string[] {
  const { agent, defaultBranch, environment, repository } = facts;
  const inEnvironment =
    environment === undefined ? "" : ` --env ${environment}`;
  const secrets = facts.missingSecrets.map(
    (name) =>
      `${facts.isSecretListRead ? "Add" : "Check that there is"} the \`${name}\` secret: \`gh secret set ${name} --repo ${repository}${inEnvironment}\`, then paste the key when it asks.`,
  );
  return [
    ...(agent === "custom" && !isMerged
      ? ['Put your agent\'s command in the "Review with your agent" step.']
      : []),
    ...(environment === undefined || facts.isEnvironmentThere
      ? []
      : [
          `Make the environment \`${environment}\` (Settings → Environments), and let only \`${defaultBranch}\` deploy to it. Then no other branch can read the key.`,
        ]),
    ...secrets,
    ...(facts.app
      ? []
      : [
          `Install the [QA Wolf app](${appUrl}) on this repository, if it isn't there. It can't open your files; it sees pull requests, changed lines included. Without it, reviews post as GitHub Actions.`,
        ]),
    ...(facts.canActionsApprove || facts.canAppApprove || !facts.approve
      ? []
      : [
          `Decide if the Fast lane may merge without a person. For that, install the [QA Wolf Code app](${codeAppUrl}) on this repository. It asks for write access to code, because GitHub counts an approval only from someone who has it. Or turn on **Allow GitHub Actions to create and approve pull requests** (Settings → Actions → General). Every workflow in this repository can then approve, not only this one. Without either, a person approves Fast lane pull requests too.`,
        ]),
    ...mergeSteps(facts),
    ...(facts.isPublic === false
      ? []
      : [
          `${facts.isPublic ? "This repository is public" : "If this repository is public"}: allow \`pull_request_target\` in its Actions policy. [GitHub blocks it by default since December 2, 2026](${policyUrl}), and until then nothing is reviewed.`,
        ]),
    ...(isMerged
      ? []
      : ["Merge this. Reviews start with the next pull request."]),
    ...(facts.isCheckRequired
      ? []
      : [
          `${isMerged ? "Make" : "After merging, make"} the check \`${reviewCheckName}\` required on \`${defaultBranch}\`. Run \`npx @qawolf/cli@latest review init\` again and it offers to do that, or do it under Settings → Rules, with ${facts.app ? `the ${reviewAppNames[facts.app]} app as its source` : "the QA Wolf app as its source once installed"}. Without that, a new commit can merge before its review is done.${
            facts.isPublic === false
              ? ""
              : " Pull requests from forks aren't reviewed, so merging one then takes someone who can bypass the rule."
          }`,
        ]),
  ];
}
