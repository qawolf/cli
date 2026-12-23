import { z } from "zod";

import { isReviewApp, reviewCheckName } from "~/core/review/names.js";

import { makeTool, type Tool, type ToolDeps } from "./tools.js";

export type GitHubFacts = {
  /** False when `gh` is missing, signed out or can't see the repository. */
  isGhReady: boolean;
  isPublic: boolean | undefined;
  secrets: ReadonlySet<string>;
  isSecretListRead: boolean;
  hasApp: boolean;
  canActionsApprove: boolean;
  isAutoMergeAllowed: boolean;
  isCheckRequired: boolean;
};

const unknown: GitHubFacts = {
  canActionsApprove: false,
  hasApp: false,
  isAutoMergeAllowed: false,
  isCheckRequired: false,
  isGhReady: false,
  isPublic: undefined,
  isSecretListRead: false,
  secrets: new Set(),
};

const viewSchema = z.object({ visibility: z.string() });
const secretsSchema = z.array(z.object({ name: z.string() }));

export const ghTool = (deps: ToolDeps): Tool => makeTool(deps, "gh");

export function parsed<Value>(
  text: string,
  schema: z.ZodType<Value>,
): Value | undefined {
  try {
    return schema.parse(JSON.parse(text));
  } catch {
    return undefined;
  }
}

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
  const own =
    secrets.exitCode === 0 ? parsed(secrets.stdout, secretsSchema) : undefined;
  const all = [...(own ?? []), ...(parsed(shared.stdout, secretsSchema) ?? [])];
  return {
    canActionsApprove: actions.stdout.trim() === "true",
    hasApp: suites.stdout.split("\n").some(isReviewApp),
    isCheckRequired: [rules, protection].some(
      (answer) =>
        answer.exitCode === 0 &&
        answer.stdout.includes(JSON.stringify(reviewCheckName)),
    ),
    isAutoMergeAllowed: settings.stdout.trim() === "true",
    isGhReady: true,
    isPublic: visibility === "PUBLIC",
    isSecretListRead: own !== undefined,
    secrets: new Set(all.map((secret) => secret.name)),
  };
}
