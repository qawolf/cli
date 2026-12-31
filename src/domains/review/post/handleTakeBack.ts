import { z } from "zod";

import { errorMessage } from "~/core/errors.js";
import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { isBaseChange } from "~/core/review/taskOfPullRequest.js";
import type { CommandContext, CommandResult } from "~/shell/commandContext.js";
import { exitCodes } from "~/shell/exit.js";

import { getClients } from "./getClients.js";
import type { ReviewPostDeps } from "./index.js";
import { PostingError } from "./required.js";
import { type Retarget, takeBackOutdated } from "./takeBackOutdated.js";
import { toLogLine } from "./toLogLine.js";

const retargetSchema = z.object({
  pull_request: z.object({
    base: z.object({ ref: z.string() }),
    head: z.object({ sha: z.string() }),
  }),
});

async function readRetarget(
  env: ReviewPostDeps["env"],
  fs: Pick<CommandContext["fs"], "readFile">,
): Promise<Retarget | undefined> {
  const eventPath = env["GITHUB_EVENT_PATH"];
  if (!eventPath)
    throw new PostingError(reviewPostMessages.missing("GITHUB_EVENT_PATH"));
  try {
    const event: unknown = JSON.parse(await fs.readFile(eventPath));
    if (!isBaseChange(event)) return undefined;
    const { base, head } = retargetSchema.parse(event).pull_request;
    return { baseRef: base.ref, headSha: head.sha };
  } catch (error) {
    throw new PostingError(
      reviewPostMessages.eventUnreadable(errorMessage(error)),
      { cause: error },
    );
  }
}

export async function handleTakeBack(
  { apiBaseUrl, fs, ui }: CommandContext,
  { pullRequest }: { pullRequest: string },
  { env, fetch, makeClient, waitingTime, writeLine }: ReviewPostDeps,
): Promise<CommandResult> {
  const repository = env["GITHUB_REPOSITORY"];
  const problems: string[] = [];
  try {
    if (!repository)
      throw new PostingError(reviewPostMessages.missing("GITHUB_REPOSITORY"));
    if (!/^[1-9]\d*$/.test(pullRequest))
      throw new PostingError(reviewPostMessages.badPullRequest);
    const retarget = await readRetarget(env, fs);
    const said = await takeBackOutdated({
      clients: await getClients({
        apexUrl: apiBaseUrl,
        env,
        fetch,
        log: (text) => writeLine(toLogLine(text)),
        makeClient,
        waitingTime,
        writeCommand: writeLine,
      }),
      pullRequest: Number(pullRequest),
      reportProblem: (problem) => void problems.push(problem),
      repository,
      retarget,
      serverUrl: env["GITHUB_SERVER_URL"] ?? "https://github.com",
    });
    if (problems.length > 0)
      return { error: problems.join(" "), exitCode: exitCodes.network };
    ui.output({ message: said }, said);
    return undefined;
  } catch (error) {
    if (!(error instanceof PostingError)) throw error;
    return { error: error.message, exitCode: exitCodes.network };
  }
}
