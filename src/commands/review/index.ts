import type { Command } from "commander";

import { declareCommandKind } from "~/commands/commandKind.js";
import { withContext } from "~/commands/context.js";
import { reviewAgents } from "~/core/review/setup/agents.js";
import {
  handleReviewInit,
  makeDefaultReviewInitDeps,
} from "~/domains/review/init/index.js";
import { handleReviewAgain } from "~/domains/review/post/handleReviewAgain.js";
import { handleTakeBack } from "~/domains/review/post/handleTakeBack.js";
import {
  handleReviewPost,
  makeDefaultPostDeps,
} from "~/domains/review/post/index.js";
import {
  handleReviewPrepare,
  makeDefaultPrepareDeps,
  type PrepareOptions,
} from "~/domains/review/prepare/index.js";
import type { SignalRegistry } from "~/shell/signals/createSignalRegistry.js";

type InitFlags = {
  codingAgent?: string;
  environment?: string;
  finish?: boolean;
  model?: string;
  pr: boolean;
  reasoning?: string;
};
type PostFlags = {
  approve: boolean;
  fix: boolean;
  headSha: string;
  keyProblem?: string;
  mergeBase?: string;
  result: string;
  wakesOnResolvedThreads?: boolean;
};

export function registerReviewCommand(
  program: Command,
  signals: SignalRegistry,
): void {
  const review = program
    .command("review")
    .description("Review pull requests with your own agent, in your own CI");

  declareCommandKind(review.command("init"), "write", {
    kindNote: "GitHub only, no QA Wolf login; local with --no-pr",
  })
    .description("Set up QA Wolf Code Review in one pull request")
    .option(
      "--coding-agent <agent>",
      `One of ${reviewAgents.join(", ")} (--agent <agent> works too)`,
    )
    .option("--model <model>", "The model the agent reviews with")
    .option("--reasoning <level>", "How hard it thinks, such as high")
    .option(
      "--environment <name>",
      "The GitHub environment that holds the agent's key",
    )
    .option("--finish", "Do the steps left on GitHub without asking")
    .option("--no-pr", "Write the files here and open no pull request")
    .addHelpText(
      "after",
      `
Examples:
  $ qawolf review init
  $ qawolf review init --agent claude
  $ qawolf review init --no-pr`,
    )
    .action(({ codingAgent, ...options }: InitFlags, command: Command) =>
      withContext(signals, (ctx) =>
        handleReviewInit(
          ctx,
          { agent: codingAgent, ...options },
          makeDefaultReviewInitDeps(),
        ),
      )({}, command),
    );

  // The workflow runs these. People never do, so help leaves them out.
  declareCommandKind(review.command("prepare", { hidden: true }), "local")
    .description("Write the agent's prompt, in the review workflow")
    .option(
      "--coding-agent <agent>",
      "Reviews when the review skill names no agent",
      "codex",
    )
    .option("--model <model>", "The model for that agent")
    .action((flags: PrepareOptions, command: Command) =>
      withContext(signals, (ctx) =>
        handleReviewPrepare(ctx, flags, makeDefaultPrepareDeps()),
      )({}, command),
    );

  declareCommandKind(review.command("take-back", { hidden: true }), "write")
    .description("Take back an approval that is out of date, in the workflow")
    .requiredOption("--pull-request <number>", "The pull request's number")
    .action((flags: { pullRequest: string }, command: Command) =>
      withContext(signals, (ctx) =>
        handleTakeBack(ctx, flags, makeDefaultPostDeps()),
      )({}, command),
    );

  declareCommandKind(review.command("again", { hidden: true }), "write")
    .description("Start the review that a comment asks for, in the workflow")
    .action((_flags: object, command: Command) =>
      withContext(signals, (ctx) =>
        handleReviewAgain(ctx, makeDefaultPostDeps()),
      )({}, command),
    );

  declareCommandKind(review.command("post", { hidden: true }), "write")
    .description("Post the agent's result, in the review workflow")
    .requiredOption("--result <file>", "The file the agent wrote")
    .requiredOption("--head-sha <sha>", "The commit that was reviewed")
    .option("--merge-base <sha>", "Where the reviewed change starts")
    .option("--key-problem <problem>", "Why the agent's key didn't work")
    .option("--no-approve", "Never approve the pull request")
    .option("--no-fix", "Never push a fix to the pull request")
    .option(
      "--wakes-on-resolved-threads",
      "This workflow runs again when a thread is resolved",
    )
    .action(({ result, ...flags }: PostFlags, command: Command) =>
      withContext(signals, (ctx) =>
        handleReviewPost(
          ctx,
          { ...flags, resultFile: result },
          makeDefaultPostDeps(),
        ),
      )({}, command),
    );
}
