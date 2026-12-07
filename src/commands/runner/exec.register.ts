import type { Command } from "commander";

import { declareCommandKind } from "~/commands/commandKind.js";
import { handleRunnerExec } from "~/domains/interactiveRunner/evaluateSnippet.js";
import type { SignalRegistry } from "~/shell/signals/createSignalRegistry.js";

import {
  runnerDeps,
  runnerFlagDescription,
  withRunnerContext,
} from "./context.js";
import { runnerGuides } from "./guides/index.js";

const execExamples = `
Examples:
  $ qawolf runner exec snippet.ts
  $ echo 'console.log(await page.title())' | qawolf runner exec -
  $ qawolf runner exec snippet.ts --file flows/checkout.flow.ts`;

export function registerRunnerExecCommand(
  runner: Command,
  signals: SignalRegistry,
): void {
  declareCommandKind(runner.command("exec <file>"), "write")
    .description(
      "Evaluate a snippet against a runner's live page. Use - to read the snippet from stdin",
    )
    .option(
      "--file <path>",
      "File to send with the snippet, with everything it imports. Where the runner supports it, a name the snippet uses without importing it resolves to what that file imports",
    )
    .option("--runner <id>", runnerFlagDescription)
    .addHelpText("after", execExamples)
    .addHelpText("after", runnerGuides.exec)
    .action(
      (
        file: string,
        opts: { file?: string; runner?: string },
        command: Command,
      ) =>
        withRunnerContext(signals, (ctx) =>
          handleRunnerExec(
            ctx,
            { contextFile: opts.file, runner: opts.runner, source: file },
            runnerDeps(ctx),
          ),
        )(opts, command),
    );
}
