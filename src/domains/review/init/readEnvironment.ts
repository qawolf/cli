import { z } from "zod";

import { ghTool, parsed } from "./github.js";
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
  const list = await ghTool(deps)([
    "secret",
    "list",
    "--repo",
    repository,
    "--env",
    name,
    "--json",
    "name",
  ]);
  const secrets = parsed(list.stdout, secretsSchema) ?? [];
  return {
    isThere: list.exitCode === 0,
    secrets: secrets.map((secret) => secret.name),
  };
}
