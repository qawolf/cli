import type {
  BrowserName,
  HarContent,
  HarMode,
  TraceMode,
  VideoMode,
} from "~/core/types.js";

export type BrowserLaunchOptions = {
  headless: boolean;
  slowMo: number;
  executablePath?: string;
};

/**
 * `launch()` options a flow can set that change its browser. The QA Wolf
 * runner passes them to Playwright, so a local run does too. Values are
 * Playwright's; the CLI only forwards them.
 */
export type FlowLaunchOptions = Partial<
  Record<"args" | "channel" | "env" | "proxy" | "timeout", unknown>
> & { executablePath?: string; slowMo?: number };

export type FlowContextOptions = Partial<
  Record<
    | "acceptDownloads"
    | "bypassCSP"
    | "colorScheme"
    | "deviceScaleFactor"
    | "extraHTTPHeaders"
    | "geolocation"
    | "hasTouch"
    | "httpCredentials"
    | "ignoreHTTPSErrors"
    | "isMobile"
    | "locale"
    | "offline"
    | "permissions"
    | "proxy"
    | "storageState"
    | "timezoneId"
    | "userAgent",
    unknown
  >
> & { viewport?: { width: number; height: number } };

/** What a flow passes to `launch()`. The run decides `headless` itself. */
export type FlowLaunchCall = {
  browser?: "chrome" | "chromium" | "firefox" | "msedge" | "webkit";
  persistentContext?: boolean;
  userDataDir?: string;
  headless?: boolean;
} & FlowLaunchOptions &
  FlowContextOptions;

export type ContextSetupOptions = {
  viewport?: { width: number; height: number };
  screen?: { width: number; height: number };
  recordVideo?: { dir: string; size: { width: number; height: number } };
  recordHar?: {
    path: string;
    mode?: "full" | "minimal";
    content?: "omit" | "embed" | "attach";
  };
};

type MinimalTracingHandle = {
  start(opts: { screenshots: boolean; snapshots: boolean }): Promise<void>;
  stop(opts?: { path?: string }): Promise<void>;
};

export type MinimalVideo = {
  path(): Promise<string>;
  delete(): Promise<void>;
};

export type MinimalPage = {
  video(): MinimalVideo | undefined;
};

export type MinimalBrowserContext = {
  setDefaultTimeout(ms: number): void;
  close(): Promise<void>;
  pages(): MinimalPage[];
  tracing: MinimalTracingHandle;
  newPage(): Promise<MinimalPage>;
};

export type MinimalBrowser = {
  newContext(
    opts: ContextSetupOptions & FlowContextOptions,
  ): Promise<MinimalBrowserContext>;
  close(): Promise<void>;
};

export type BrowserDep = {
  launch(
    opts: BrowserLaunchOptions & FlowLaunchOptions,
  ): Promise<MinimalBrowser>;
  launchPersistentContext(
    userDataDir: string,
    opts: BrowserLaunchOptions &
      ContextSetupOptions &
      FlowLaunchOptions &
      FlowContextOptions,
  ): Promise<MinimalBrowserContext>;
};

export type WebLaunchDeps = {
  chromium: BrowserDep;
  firefox: BrowserDep;
  webkit: BrowserDep;
};

export type WebLaunchOptions = {
  browser: BrowserName;
  headed: boolean;
  slowMo: number;
  executablePath?: string;
  video: VideoMode;
  trace: TraceMode;
  outputDir: string;
  timeout: number;
  artifactDir?: string;
  har?: HarMode;
  harContent?: HarContent;
};

export type LaunchCallOptions = {
  browserContext?: "persistent";
  userDataDir?: string;
};

export type CleanupResult = {
  videoPaths: string[];
  tracePaths: string[];
};

export type WebLaunchContext = {
  launch(opts?: LaunchCallOptions): Promise<void>;
  pages(): MinimalPage[];
  cleanup(passed: boolean): Promise<CleanupResult>;
};
