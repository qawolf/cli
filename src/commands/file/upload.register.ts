import type { Command } from "commander";

import { declareCommandKind } from "~/commands/commandKind.js";
import { withAuthContext } from "~/commands/context.js";
import { handleFileUpload } from "~/domains/file/upload.js";
import { openFileAsBlob, putSignedUrl } from "~/shell/platform/putSignedUrl.js";
import type { SignalRegistry } from "~/shell/signals/createSignalRegistry.js";

const uploadExamples = `
Examples:
  $ qawolf file upload journeys.csv
  $ qawolf file upload voice.wav --folder audio
  $ qawolf file upload fixtures
  $ qawolf file upload fixtures/* --folder q3

A file keeps its name. A folder keeps its name and the paths of the files in
it: fixtures/a/b.csv goes to fixtures/a/b.csv, or q3/fixtures/a/b.csv with
--folder q3. A file already at that path is replaced. Flows read the files
from TEAM_STORAGE_DIR.`;

type UploadFlags = {
  folder?: string;
  workspaceId?: string;
};

export function registerFileUploadCommand(
  file: Command,
  signals: SignalRegistry,
): void {
  declareCommandKind(file.command("upload <paths...>"), "write")
    .description(
      "Upload files or folders into team storage, where flows read them from TEAM_STORAGE_DIR. Runs file requestUpload and the PUT for every file in one step",
    )
    .option(
      "--folder <folder>",
      "The team storage folder to upload into, such as audio or uploads/q3. Without it, uploads go to the top of team storage",
    )
    .option(
      "--workspace-id <id>",
      "The workspace to upload into. Required when authenticating with an organization or user API key",
    )
    .addHelpText("after", uploadExamples)
    .action((paths: string[], opts: UploadFlags, command: Command) =>
      withAuthContext(signals, (ctx) =>
        handleFileUpload(
          ctx,
          { folder: opts.folder, paths, workspaceId: opts.workspaceId },
          {
            openFile: (path) => openFileAsBlob(ctx.fs, path),
            putFile: (args) => putSignedUrl(args),
          },
        ),
      )(opts, command),
    );
}
