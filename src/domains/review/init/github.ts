import { z } from "zod";

import { isReviewApp, type ReviewApp } from "~/core/review/names.js";
import {
  findReleaseRules,
  releaseBranchSearches,
} from "~/core/review/skipRules.js";

import { makeTool, type Tool, type ToolDeps } from "./tools.js";
import { parsed } from "./parsed.js";
import { readIsCheckRequired } from "./readIsCheckRequired.js";

export type GitHubFacts = {
  /** False when `gh` is missing, signed out or can't see the repository. */
  isGhReady: boolean;
  isPublic: boolean | undefined;
  secrets: ReadonlySet<string>;
  isSecretListRead: boolean;
  app: ReviewApp | undefined;
  canActionsApprove: boolean;
  canAppApprove: boolean;
  isAutoMergeAllowed: boolean;
  isCheckRequired: boolean;
  releaseRules: readonly string[];
};

const unknown: GitHubFacts = {
  app: undefined,
  canActionsApprove: false,
  canAppApprove: false,
  isAutoMergeAllowed: false,
  isCheckRequired: false,
  isGhReady: false,
  isPublic: undefined,
  isSecretListRead: false,
  releaseRules: [],
  secrets: new Set(),
};

const viewSchema = z.object({ visibility: z.string() });
const secretsSchema = z.array(z.object({ name: z.string() }));
const pullsSchema = z.array(
  z.object({
    author: z.object({ is_bot: z.boolean().optional(), login: z.string() }),
    headRefName: z.string(),
  }),
);

const pullsArgs = (repository: string, search: string): string[] => [
  "pr",
  "list",
  "--repo",
  repository,
  "--state",
  "all",
  "--limit",
  "5",
  "--search",
  search,
  "--json",
  "author,headRefName",
];

export const ghTool = (deps: ToolDeps): Tool => makeTool(deps, "gh");

/** Only reads. What GitHub won't say stays unknown, and is asked of the person instead. */
export async function readGitHubFacts(
  deps: ToolDeps,
  { name, defaultBranch }: { name: string; defaultBranch: string },
): Promise<GitHubFacts> {
  const gh = ghTool(deps);
  const view = await gh(["repo", "view", name, "--json", "visibility"]);
  const visibility =
    view.exitCode === 0
      ? parsed(view.stdout, viewSchema)?.visibility
      : undefined;
  if (visibility === undefined) return unknown;
  const branch = encodeURIComponent(defaultBranch);
  const api = (path: string, ...rest: string[]) =>
    gh(["api", `repos/${name}/${path}`, ...rest]);
  const [secrets, shared, suites, actions, rules, protection, settings] =
    await Promise.all([
      gh(["secret", "list", "--repo", name, "--json", "name"]),
      api("actions/organization-secrets", "--jq", ".secrets"),
      // GitHub opens a check suite for every installed app that can post checks.
      api(`commits/${branch}/check-suites`, "--jq", ".check_suites[].app.slug"),
      api(
        "actions/permissions/workflow",
        "--jq",
        ".can_approve_pull_request_reviews",
      ),
      api(`rules/branches/${branch}`),
      api(`branches/${branch}/protection/required_status_checks`),
      gh(["api", `repos/${name}`, "--jq", ".allow_auto_merge"]),
    ]);
  const releases = await Promise.all(
    releaseBranchSearches.map((search) => gh(pullsArgs(name, search))),
  );
  const own =
    secrets.exitCode === 0 ? parsed(secrets.stdout, secretsSchema) : undefined;
  const all = [...(own ?? []), ...(parsed(shared.stdout, secretsSchema) ?? [])];
  const apps = suites.stdout.split("\n").filter(isReviewApp);
  const app = apps.includes("qa-wolf") ? "qa-wolf" : apps[0];
  return {
    canActionsApprove: actions.stdout.trim() === "true",
    canAppApprove: apps.includes("qa-wolf-code"),
    app,
    isCheckRequired: readIsCheckRequired({
      app,
      protection: protection.stdout,
      rules: rules.stdout,
    }),
    isAutoMergeAllowed: settings.stdout.trim() === "true",
    isGhReady: true,
    isPublic: visibility === "PUBLIC",
    isSecretListRead: own !== undefined,
    releaseRules: findReleaseRules(
      releases.flatMap(({ stdout }) => parsed(stdout, pullsSchema) ?? []),
    ),
    secrets: new Set(all.map((secret) => secret.name)),
  };
}
