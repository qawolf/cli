import { readSkillSetting } from "./skillSetting.js";

export const skippedResult = '{"skipped":true,"version":1}';

type SkipRule = { branch: RegExp; login: string };

function parseRule(entry: string): SkipRule {
  const [login = "", ...rest] = entry.replace(/^@/, "").split(":");
  const pattern = rest.length === 0 ? "*" : rest.join(":");
  const parts = pattern
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"));
  return {
    branch: new RegExp(`^${parts.join(".*")}$`),
    login: login.toLowerCase(),
  };
}

export function skipsReview(
  skill: string,
  { authorLogin, headRef }: { authorLogin: string; headRef: string },
): boolean {
  return readSkillSetting(skill, "skip")
    .split(/[\s,]+/)
    .filter((entry) => entry !== "")
    .map(parseRule)
    .some(
      ({ branch, login }) =>
        login === authorLogin.toLowerCase() && branch.test(headRef),
    );
}

const releaseBranches = ["changeset-release/", "release-please--"];

export const releaseBranchSearches: readonly string[] = releaseBranches.map(
  (start) => `head:${start.replace(/[/-]+$/, "")}`,
);

type OpenedBy = {
  author: { is_bot?: boolean | undefined; login: string };
  headRefName: string;
};

export function findReleaseRules(pulls: readonly OpenedBy[]): string[] {
  const rules = pulls.flatMap(({ author, headRefName }) => {
    const start = releaseBranches.find((one) => headRefName.startsWith(one));
    if (start === undefined || author.is_bot !== true) return [];
    return [`${author.login.replace(/^app\//, "")}[bot]:${start}*`];
  });
  return [...new Set(rules)];
}
