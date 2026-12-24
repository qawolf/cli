import { z } from "zod";

import { ghTool } from "./github.js";
import { parsed } from "./parsed.js";
import type { ToolDeps } from "./tools.js";

const secretsSchema = z.array(z.object({ name: z.string() }));

export type EnvironmentFacts = {
  isThere: boolean;
  secrets: readonly string[];
};

export async function readEnvironment(
  deps: ToolDeps,
  { name, repository }: { name: string; repository: string },
): Promise<EnvironmentFacts> {
  const gh = ghTool(deps);
  const path = `repos/${repository}/environments/${name}`;
  const [list, custom, count] = await Promise.all([
    gh(
      ["secret", "list", "--repo", repository].concat(
        ["--env", name],
        ["--json", "name"],
      ),
    ),
    gh([
      "api",
      path,
      "--jq",
      ".deployment_branch_policy.custom_branch_policies",
    ]),
    gh(["api", `${path}/deployment-branch-policies`, "--jq", ".total_count"]),
  ]);
  const isClosedToAll =
    custom.stdout.trim() === "true" && count.stdout.trim() === "0";
  const secrets = parsed(list.stdout, secretsSchema) ?? [];
  return {
    isThere: list.exitCode === 0 && !isClosedToAll,
    secrets: secrets.map((secret) => secret.name),
  };
}
