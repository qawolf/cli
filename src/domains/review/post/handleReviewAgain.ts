import { z } from "zod";

import { errorMessage } from "~/core/errors.js";
import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import type { CommandContext, CommandResult } from "~/shell/commandContext.js";
import { exitCodes } from "~/shell/exit.js";

import { getClients } from "./getClients.js";
import type { ReviewPostDeps } from "./index.js";
import { PostingError } from "./required.js";
import { type AskingComment, reviewAgain } from "./reviewAgain.js";
import { toLogLine } from "./toLogLine.js";

const eventSchema = z.object({
  comment: z.object({
    body: z.string(),
    user: z.object({ login: z.string(), type: z.string() }),
  }),
  issue: z.object({ number: z.number() }),
});

async function readComment(
  fs: Pick<CommandContext["fs"], "readFile">,
  path: string,
): Promise<AskingComment> {
  try {
    const event = eventSchema.parse(JSON.parse(await fs.readFile(path)));
    const { body, user } = event.comment;
    return {
      author: user.login,
      body,
      isByBot: user.type === "Bot",
      pullRequest: event.issue.number,
    };
  } catch (error) {
    throw new PostingError(
      reviewPostMessages.eventUnreadable(errorMessage(error)),
      { cause: error },
    );
  }
}

export async function handleReviewAgain(
  { apiBaseUrl, fs, ui }: CommandContext,
  { env, fetch, makeClient, waitingTime, writeLine }: ReviewPostDeps,
): Promise<CommandResult> {
  const read = (name: string) => {
    const value = env[name];
    if (!value) throw new PostingError(reviewPostMessages.missing(name));
    return value;
  };
  try {
    const repository = read("GITHUB_REPOSITORY");
    const serverUrl = env["GITHUB_SERVER_URL"] ?? "https://github.com";
    const said = await reviewAgain({
      clients: await getClients({
        apexUrl: apiBaseUrl,
        env,
        fetch,
        log: (text) => writeLine(toLogLine(text)),
        makeClient,
        waitingTime,
        writeCommand: writeLine,
      }),
      comment: await readComment(fs, read("GITHUB_EVENT_PATH")),
      repository,
      runUrl: `${serverUrl}/${repository}/actions/runs/${read("GITHUB_RUN_ID")}`,
      serverUrl,
    });
    ui.output({ message: said }, said);
    return undefined;
  } catch (error) {
    if (!(error instanceof PostingError)) throw error;
    return { error: error.message, exitCode: exitCodes.network };
  }
}
