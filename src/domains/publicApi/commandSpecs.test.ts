import { describe, expect, it } from "bun:test";
import { publicContractsV1 } from "@qawolf/api-contracts/v1";
import { z } from "zod";

import { buildCommandSpecs } from "./commandSpecs.js";
import {
  clearableFlagPaths,
  negatedFlagPaths,
  skippedContractNames,
} from "./skippedContracts.js";
import { standInAnnotationJustifications } from "./contract.fixtures.js";

describe("buildCommandSpecs", () => {
  it("flattens the published contract tree into command specs", () => {
    const specs = buildCommandSpecs(publicContractsV1, {
      skipContractNames: skippedContractNames,
      negatedFlagPaths,
    });

    const runCreate = specs.find(
      (spec) => spec.trpcPath === "public.run.create",
    );
    expect(runCreate).toBeDefined();
    expect(runCreate?.commandPath).toEqual(["run", "create"]);
    expect(runCreate?.kind).toBe("write");
    expect(runCreate?.description).toBe(
      publicContractsV1.run.create.description,
    );
    expect(runCreate?.contract).toBe(publicContractsV1.run.create);
    expect(runCreate?.flags.map((flag) => flag.path.join("."))).toEqual([
      "aiTaskId",
      "builds",
      "chatSessionId",
      "environmentId",
      "environmentVariables",
      "ignoreRules",
      "investigateFailures",
      "pullRequestNumber",
      "repository",
      "resolutionRunMode",
      "workspaceId",
      "flowIds",
      "tagNames",
    ]);
  });

  it("skips contracts named in skipContractNames without building their specs", () => {
    // Unmappable input proves the skip happens before flag building: a
    // hand-written contract never has to be expressible as generated flags.
    const skipped = {
      annotations: {
        destructiveHint: false,
        openWorldHint: false,
        readOnlyHint: true,
      },
      annotationJustifications: standInAnnotationJustifications,
      description: "Hand-written elsewhere",
      input: z.object({ counts: z.array(z.number()) }),
      kind: "read",
      name: "flow.list",
      output: z.object({}),
    } as const;
    const kept = {
      annotations: {
        destructiveHint: false,
        openWorldHint: false,
        readOnlyHint: true,
      },
      annotationJustifications: standInAnnotationJustifications,
      description: "Generated",
      input: z.object({ runId: z.string() }),
      kind: "read",
      name: "run.get",
      output: z.object({}),
    } as const;

    const specs = buildCommandSpecs(
      { flow: { list: skipped }, run: { get: kept } },
      { skipContractNames: new Set(["flow.list"]) },
    );

    expect(specs.map((spec) => spec.trpcPath)).toEqual(["public.run.get"]);
  });

  it("names only contracts that exist in skippedContractNames", () => {
    // A renamed contract would otherwise slip past the skip list into the CLI.
    const contractNames: string[] = [];
    const walk = (node: object) => {
      for (const value of Object.values(node) as unknown[]) {
        if (typeof value !== "object" || value === null) continue;
        if ("input" in value && "name" in value)
          contractNames.push(String(value.name));
        else walk(value);
      }
    };
    walk(publicContractsV1);

    const stale = [...skippedContractNames].filter(
      (name) => !contractNames.includes(name),
    );

    expect(stale).toEqual([]);
  });

  it("names only flags the installed contracts generate in clearableFlagPaths", () => {
    const specs = buildCommandSpecs(publicContractsV1, {
      skipContractNames: skippedContractNames,
      clearableFlagPaths,
    });
    const cleared = specs.flatMap((spec) =>
      spec.flags
        .filter((flag) => flag.clearFlag !== undefined)
        .map((flag) => [...spec.commandPath, ...flag.path].join(".")),
    );

    expect(cleared.sort()).toEqual([...clearableFlagPaths].sort());
  });

  it("throws when a contract name does not match its position in the tree", () => {
    const contract = {
      annotations: {
        destructiveHint: false,
        openWorldHint: false,
        readOnlyHint: true,
      },
      annotationJustifications: standInAnnotationJustifications,
      description: "Mismatched",
      input: z.object({}),
      kind: "read",
      name: "other.path",
      output: z.object({}),
    } as const;

    expect(() => buildCommandSpecs({ run: { create: contract } })).toThrow(
      'Contract at "run.create" declares name "other.path"',
    );
  });

  it("throws when a contract input cannot be expressed as flags", () => {
    const contract = {
      annotations: {
        destructiveHint: false,
        openWorldHint: false,
        readOnlyHint: true,
      },
      annotationJustifications: standInAnnotationJustifications,
      description: "Unmappable",
      input: z.object({ counts: z.array(z.number()) }),
      kind: "read",
      name: "run.inspect",
      output: z.object({}),
    } as const;

    expect(() => buildCommandSpecs({ run: { inspect: contract } })).toThrow(
      'Contract "run.inspect" input "counts"',
    );
  });
});
