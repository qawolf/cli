// oxlint-disable eslint/max-lines -- The SDK publishes this self-contained type module; splitting it would require publishing additional declaration files.
import type {
  InspectOnRunnerRequest,
  JournalStream,
  PublicApiInput,
  PublicApiOutput,
  ReadJournalResponse,
  RunnerAction,
  RunnerNameForPublicApi,
  publicContractsV1,
} from "@qawolf/api-contracts/v1";

type Runner = typeof publicContractsV1.runner;

export type RunnerSdkOptions = {
  /** A QA Wolf team API key. The SDK never reads the CLI's stored credentials. */
  apiKey: string;
  /** Defaults to `QAWOLF_HOST_URL`, then `https://app.qawolf.com`. */
  baseUrl?: string | undefined;
  /** Where a run collects its files from. Defaults to `process.cwd()`. */
  cwd?: string | undefined;
  fetch?: typeof globalThis.fetch | undefined;
};

export type SdkResult<Value> =
  | {
      error: string;
      /**
       * What the platform said beyond the headline, and what to do about it:
       * the reason a runner is gone, which of `--runner`, `QAWOLF_RUNNER_ID` or
       * the stored default named it, the command that brings one back.
       */
      errorDetail?: string;
      ok: false;
    }
  | { ok: true; value: Value };

export type RunSelection =
  | "whole-flow"
  | { endLine: number; linesIn: LinesLocation; startLine: number };

export type LinesLocation = "entry-point" | { filePath: string };

export type RunEnvironment = "ambient" | { id: string };

/**
 * Which file travels with a snippet beyond the ones it imports. Under either,
 * the project files the snippet imports by a literal path travel too, resolved
 * from `src/`, where the runner places it.
 *
 * - `"no-imports"` names no extra file. Despite the name, the snippet's own
 *   imports still travel; nothing is sent only when it imports none of the
 *   project.
 * - `{ filePath }` also sends that file and everything it imports, for a file
 *   the snippet reaches some other way, like an import built from a variable.
 *   Where the runner supports it, a name the snippet uses without importing
 *   it resolves to what that file imports, in its import order, as in lines
 *   selected from that file. Elsewhere it can come from another sent file
 *   that exports the same name; importing the one meant, as in
 *   `await import("./pages/login.ts")`, works on every runner.
 *
 * Neither runs the snippet inside a file. It runs as its own file in `src/`.
 */
export type SnippetScope = "no-imports" | { filePath: string };

export type HighlightRequest = "clear" | { selector: string };

export type PackageVersion = "latest" | { exact: string };

export type RunnerFamily = "default" | { name: RunnerNameForPublicApi };

export type JournalWindow =
  | "newest"
  | { sinceSequence: number }
  | { tail: number };

export type RunFilter = "all-runs" | { runId: string };

export type LaunchRequest = { id: string; runnerFamily: RunnerFamily };

export type RunnerRequest = { runnerId: string };

/** Start and stop name the same UUID, so a retry cannot target a later capture. */
export type RecordRequest = RunnerRequest &
  Pick<PublicApiInput<Runner["record"]>, "command">;
export type RecordingsRequest = RunnerRequest &
  Pick<PublicApiInput<Runner["recordings"]>, "recordingId" | "pageToken">;
/** Runner refusal is carried on result.outcome, inside the platform answer. */
export type RecordResponse = PublicApiOutput<Runner["record"]>;
export type Recordings = PublicApiOutput<Runner["recordings"]>;

export type RunRequest = RunnerRequest & {
  entryPointPath: string;
  environment: RunEnvironment;
  selection: RunSelection;
};

export type EventsRequest = RunnerRequest & {
  runFilter: RunFilter;
  stream: JournalStream;
  window: JournalWindow;
};

export type ActRequest = RunnerRequest & {
  action: RunnerAction;
  /**
   * Ask the runner to answer with a screenshot taken after the action, on
   * `imageJpegBase64`. One call instead of an act and a screenshot, with no
   * fixed wait between them. An action that did not take effect answers with
   * one too, and the screen can be absent even when asked for.
   */
  withScreenshot?: boolean;
};

export type EvaluateSnippetRequest = RunnerRequest & {
  scope: SnippetScope;
  source: string;
};

export type InspectRequest = RunnerRequest & {
  request: InspectOnRunnerRequest;
};

export type ImportPackageRequest = RunnerRequest & {
  name: string;
  version: PackageVersion;
};

export type HighlightSelectorRequest = RunnerRequest & {
  highlight: HighlightRequest;
};

export type PromoteSnapshotRequest = RunnerRequest & {
  baselinePath: string;
  screenshotPath: string;
};

export type LaunchedRunner = PublicApiOutput<Runner["launch"]>;
export type TerminatedRunner = PublicApiOutput<Runner["terminate"]>;
export type StoppedRun = PublicApiOutput<Runner["stopRun"]>;
export type Screenshot = PublicApiOutput<Runner["takeScreenshot"]>;
export type PerformedAction = PublicApiOutput<Runner["performAction"]>;
export type EvaluatedSnippet = PublicApiOutput<Runner["evaluateSnippet"]>;
export type Inspected = PublicApiOutput<Runner["inspect"]>;
export type ImportedPackage = PublicApiOutput<Runner["importPackage"]>;
export type HighlightedSelector = PublicApiOutput<Runner["highlightSelector"]>;
export type PromotedSnapshot = PublicApiOutput<Runner["promoteSnapshot"]>;

/** A journal window, as the public API answers it. */
export type Journal = ReadJournalResponse;

/** The CLI's own answer: the file set it sent whole, or only what changed. */
export type FileSync = "delta" | "full";

/**
 * `fileSync` and `bootstrappedRunner` are the CLI's own, so this is not the
 * `runner.runFlow` output verbatim.
 */
export type SubmittedRun = {
  bootstrappedRunner: boolean;
  fileSync: FileSync;
  runId: string;
};

/**
 * A runner running on the team. `isDefault` and `launchedHere` are this working
 * directory's own knowledge, which the API has no notion of.
 */
export type ListedRunner = {
  id: string;
  isDefault: boolean;
  launchedHere: boolean;
  runnerName: string;
  /** The QA Wolf page for this runner, showing its screen once it has one. */
  url: string;
};

export type KeptAlive = { id: string };
