import { reviewCheckName } from "~/core/review/names.js";

import type { PullRequestFacts } from "./renderPullRequestBody.js";

const appUrl = "https://github.com/apps/qa-wolf";
const policyUrl =
  "https://github.blog/changelog/2026-11-02-pull_request_target-blocked-by-default-december-2";

/** Only the steps that are really left, in the order they work. */
export function renderStepsLeft(
  facts: PullRequestFacts,
  { isMerged }: { isMerged: boolean },
): string[] {
  const { agent, defaultBranch, repository } = facts;
  const secrets = facts.missingSecrets.map(
    (name) =>
      `${facts.isSecretListRead ? "Add" : "Check that there is"} the \`${name}\` secret: \`gh secret set ${name} --repo ${repository}\`, then paste the key when it asks.`,
  );
  return [
    ...(agent === "custom" && !isMerged
      ? ['Put your agent\'s command in the "Review with your agent" step.']
      : []),
    ...secrets,
    ...(facts.hasApp
      ? []
      : [
          `Install the [QA Wolf app](${appUrl}) on this repository, if it isn't there. It can't open your files; it sees pull requests, changed lines included. Without it, reviews post as GitHub Actions.`,
        ]),
    ...(facts.canActionsApprove || !facts.approve
      ? []
      : [
          "Decide if the Fast lane may merge without a person. For that, turn on **Allow GitHub Actions to create and approve pull requests** (Settings → Actions → General). Every workflow in this repository can then approve, not only this one. While it is off, a person approves Fast lane pull requests too.",
        ]),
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
          `${isMerged ? "Make" : "After merging, make"} the check \`${reviewCheckName}\` required on \`${defaultBranch}\` (Settings → Rules), with the QA Wolf app as its source once installed. Without that, a new commit can merge before its review is done.${
            facts.isPublic === false
              ? ""
              : " Pull requests from forks aren't reviewed, so merging one then takes someone who can bypass the rule."
          }`,
        ]),
  ];
}
