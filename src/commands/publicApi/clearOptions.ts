import { Option, type Command } from "commander";

import type { FlagSpec } from "~/core/publicApi/flagSpecs.js";
import type { CommandSpec } from "~/domains/publicApi/commandSpecs.js";

// Added after its flag, so Commander leaves an omitted pair undefined.
export function addClearOption(command: Command, flag: FlagSpec): void {
  if (flag.clearFlag === undefined) return;
  const clear = new Option(flag.clearFlag.flag, flag.clearFlag.description);
  if (flag.clearFlag.optionKey !== flag.optionKey) {
    clear.conflicts(flag.optionKey);
  }
  command.addOption(clear);
}

// Commander gives a lone `--no-<flag>` the default `true`; a flag the caller
// left out sends nothing, as it did before the flag existed.
export function withoutNegatedDefaults(
  spec: CommandSpec,
  command: Command,
  options: Record<string, unknown>,
): Record<string, unknown> {
  const defaulted = new Set(
    spec.flags
      .filter(
        (flag) =>
          flag.flag.startsWith("--no-") &&
          command.getOptionValueSource(flag.optionKey) === "default",
      )
      .map((flag) => flag.optionKey),
  );
  return Object.fromEntries(
    Object.entries(options).filter(([key]) => !defaulted.has(key)),
  );
}
