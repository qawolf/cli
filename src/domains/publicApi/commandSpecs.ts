import type {
  AnyPublicApiContract,
  PublicApiContractKind,
} from "@qawolf/api-contracts/v1";

import { buildFlagSpecs, type FlagSpec } from "~/core/publicApi/flagSpecs.js";

import { flagName } from "./flagValues.js";

// Router-shaped tree of public API contracts, mirroring the (unexported)
// router type in @qawolf/api-contracts.
export type ContractTree = {
  [namespaceOrEndpoint: string]: AnyPublicApiContract | ContractTree;
};

export type CommandSpec = {
  // CLI command path, e.g. ["run", "create"] for `qawolf run create`.
  commandPath: string[];
  // Full tRPC procedure path; public contracts mount under `public`.
  trpcPath: string;
  kind: PublicApiContractKind;
  description: string;
  flags: FlagSpec[];
  contract: AnyPublicApiContract;
};

function isContract(
  value: AnyPublicApiContract | ContractTree,
): value is AnyPublicApiContract {
  return "name" in value && typeof value.name === "string";
}

function withClearFlag(flag: FlagSpec): FlagSpec {
  const name = flagName(flag);
  if (flag.kind === "boolean") {
    return {
      ...flag,
      clearFlag: {
        flag: name.replace(/^--/, "--no-"),
        optionKey: flag.optionKey,
        description: `Send false for ${name}.`,
      },
    };
  }
  if (flag.kind === "string-array") {
    const clearName = name.replace(/^--/, "--clear-");
    return {
      ...flag,
      clearFlag: {
        flag: clearName,
        optionKey: `clear${flag.optionKey.slice(0, 1).toUpperCase()}${flag.optionKey.slice(1)}`,
        description: `Send an empty list for ${name}.`,
      },
    };
  }
  throw new Error(
    `Flag ${name} is ${flag.kind}; only boolean and list flags can be cleared.`,
  );
}

function buildSpec(
  contract: AnyPublicApiContract,
  path: string[],
  options: BuildOptions,
): CommandSpec {
  const dottedPath = path.join(".");
  if (contract.name !== dottedPath) {
    throw new Error(
      `Contract at "${dottedPath}" declares name "${contract.name}"; names must match their position in the contract tree.`,
    );
  }

  const flags = buildFlagSpecs(contract.input);
  if (!flags.ok) {
    throw new Error(
      `Contract "${contract.name}" input "${flags.field}" cannot be mapped to a CLI flag: ${flags.reason}`,
    );
  }

  return {
    commandPath: path,
    trpcPath: `public.${contract.name}`,
    kind: contract.kind,
    description: contract.description,
    flags: flags.flags.map((flag) => {
      const flagPath = [...path, ...flag.path].join(".");
      if (options.negatedFlagPaths?.has(flagPath)) {
        return { ...flag, flag: flag.flag.replace(/^--/, "--no-") };
      }
      return options.clearableFlagPaths?.has(flagPath)
        ? withClearFlag(flag)
        : flag;
    }),
    contract,
  };
}

type BuildOptions = {
  // Contracts served by hand-written commands. Skipped before spec building,
  // so a hand-written contract never has to be expressible as generated flags.
  skipContractNames?: ReadonlySet<string>;
  negatedFlagPaths?: ReadonlySet<string>;
  clearableFlagPaths?: ReadonlySet<string>;
};

export function buildCommandSpecs(
  tree: ContractTree,
  options: BuildOptions = {},
): CommandSpec[] {
  const skip = options.skipContractNames;
  const walk = (node: ContractTree, path: string[]): CommandSpec[] =>
    Object.entries(node).flatMap(([key, value]) => {
      const childPath = [...path, key];
      if (!isContract(value)) return walk(value, childPath);
      if (skip?.has(childPath.join("."))) return [];
      return [buildSpec(value, childPath, options)];
    });
  return walk(tree, []);
}
