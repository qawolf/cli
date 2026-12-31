import { Option, type Command } from "commander";
import { publicContractsV1 } from "@qawolf/api-contracts/v1";

import { withAuthContext } from "~/commands/context.js";
import {
  buildCommandSpecs,
  type CommandSpec,
  type ContractTree,
} from "~/domains/publicApi/commandSpecs.js";
import { handlePublicApiCommand } from "~/domains/publicApi/handle.js";
import {
  clearableFlagPaths,
  negatedFlagPaths,
  skippedContractNames,
} from "~/domains/publicApi/skippedContracts.js";
import { declareCommandKind } from "~/commands/commandKind.js";
import type { SignalRegistry } from "~/shell/signals/createSignalRegistry.js";

import { addClearOption, withoutNegatedDefaults } from "./clearOptions.js";
import { commandExamples } from "./commandExamples.js";
import {
  optionEnvironmentVariable,
  withoutRefusedAmbientValues,
} from "./environmentOptions.js";

type AuthDeps = Parameters<typeof withAuthContext>[2];

type Options = {
  // Defaults to the published contract tree; tests inject custom trees.
  contracts?: ContractTree;
  // Threaded through withAuthContext so tests can fake auth and the client.
  authDeps?: AuthDeps;
};

// Curated descriptions for generated command groups so top-level --help reads
// like the hand-written entries; unlisted namespaces fall back to a generic line.
const groupDescriptions: Record<string, string> = {
  run: "Trigger and manage QA Wolf runs on the platform",
};

function resolveGroup(parent: Command, segment: string): Command {
  const existing = parent.commands.find(
    (command) => command.name() === segment,
  );
  return (
    existing ??
    parent
      .command(segment)
      .description(
        groupDescriptions[segment] ?? `QA Wolf public API ${segment} commands`,
      )
  );
}

function registerSpec(
  program: Command,
  signals: SignalRegistry,
  spec: CommandSpec,
  authDeps: AuthDeps | undefined,
): void {
  const groupPath = spec.commandPath.slice(0, -1);
  const leafName = spec.commandPath[spec.commandPath.length - 1];
  if (leafName === undefined) {
    throw new Error(`Contract "${spec.trpcPath}" has an empty command path.`);
  }

  const parent = groupPath.reduce(resolveGroup, program);
  if (parent.commands.some((command) => command.name() === leafName)) {
    throw new Error(
      `Generated command "${spec.commandPath.join(
        " ",
      )}" collides with an existing command.`,
    );
  }

  const command = declareCommandKind(
    parent.command(leafName),
    spec.kind,
  ).description(spec.description);
  const examples = commandExamples[spec.commandPath.join(" ")];
  if (examples) command.addHelpText("after", examples);
  for (const flag of spec.flags) {
    const environmentVariable = optionEnvironmentVariable(spec, flag.path);
    if (environmentVariable) {
      const option = new Option(flag.flag, flag.description).env(
        environmentVariable,
      );
      if (flag.required) option.makeOptionMandatory();
      command.addOption(option);
    } else if (flag.required) {
      command.requiredOption(flag.flag, flag.description);
    } else {
      command.option(flag.flag, flag.description);
    }
    addClearOption(command, flag);
  }

  command.action((options: Record<string, unknown>, leaf: Command) =>
    withAuthContext(
      signals,
      (ctx) =>
        handlePublicApiCommand(
          ctx,
          spec,
          withoutRefusedAmbientValues(
            spec,
            leaf,
            withoutNegatedDefaults(spec, leaf, options),
          ),
        ),
      authDeps ?? {},
    )(options, leaf),
  );
}

// Registers one CLI command per public API contract. Adding a contract to
// @qawolf/api-contracts and updating the dependency is all it takes for a
// new `qawolf <namespace> <action>` command to exist.
export function registerPublicApiCommands(
  program: Command,
  signals: SignalRegistry,
  options: Options = {},
): void {
  const specs = buildCommandSpecs(options.contracts ?? publicContractsV1, {
    skipContractNames: skippedContractNames,
    negatedFlagPaths,
    clearableFlagPaths,
  });
  for (const spec of specs) {
    registerSpec(program, signals, spec, options.authDeps);
  }
}
