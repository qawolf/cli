import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import type { CommandContext, CommandResult } from "~/shell/commandContext.js";
import { exitCodes } from "~/shell/exit.js";

import { getClients } from "./getClients.js";
import type { ReviewPostDeps } from "./index.js";
import { PostingError } from "./required.js";
import { takeBackOlder } from "./takeBackOlder.js";
import { toLogLine } from "./toLogLine.js";

export async function handleTakeBack(
  { apiBaseUrl, ui }: CommandContext,
  { pullRequest }: { pullRequest: string },
  { env, fetch, makeClient, writeLine }: ReviewPostDeps,
): Promise<CommandResult> {
  const repository = env["GITHUB_REPOSITORY"];
  const problems: string[] = [];
  try {
    if (!repository)
      throw new PostingError(reviewPostMessages.missing("GITHUB_REPOSITORY"));
    if (!/^[1-9]\d*$/.test(pullRequest))
      throw new PostingError(reviewPostMessages.badPullRequest);
    const said = await takeBackOlder({
      clients: await getClients({
        apexUrl: apiBaseUrl,
        env,
        fetch,
        log: (text) => writeLine(toLogLine(text)),
        makeClient,
        writeCommand: writeLine,
      }),
      pullRequest: Number(pullRequest),
      reportProblem: (problem) => void problems.push(problem),
      repository,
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
