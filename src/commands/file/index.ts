import type { Command } from "commander";

import type { SignalRegistry } from "~/shell/signals/createSignalRegistry.js";

import { registerFileUploadCommand } from "./upload.register.js";

/**
 * Registers the `file` group with its hand-written `upload`. The generated
 * `file.*` commands join this group afterwards.
 */
export function registerFileCommand(
  program: Command,
  signals: SignalRegistry,
): void {
  const file = program
    .command("file")
    .description(
      "Upload, list, download and delete the files flows read from team storage",
    );

  registerFileUploadCommand(file, signals);
}
