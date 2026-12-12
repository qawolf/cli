import type {
  BrowserLaunchOptions,
  FlowContextOptions,
  FlowLaunchCall,
  FlowLaunchOptions,
} from "./types.js";

// Same names the QA Wolf runner passes through to Playwright. executablePath,
// slowMo and viewport are also run options, so they are picked with a type check.
const launchOptionNames = [
  "args",
  "channel",
  "env",
  "proxy",
  "timeout",
] as const satisfies readonly (keyof FlowLaunchOptions)[];

const contextOptionNames = [
  "acceptDownloads",
  "bypassCSP",
  "colorScheme",
  "deviceScaleFactor",
  "extraHTTPHeaders",
  "geolocation",
  "hasTouch",
  "httpCredentials",
  "ignoreHTTPSErrors",
  "isMobile",
  "locale",
  "offline",
  "permissions",
  "proxy",
  "storageState",
  "timezoneId",
  "userAgent",
] as const satisfies readonly (keyof FlowContextOptions)[];

function pickDefined<Name extends keyof FlowLaunchCall>(
  call: FlowLaunchCall | undefined,
  names: readonly Name[],
): Partial<Pick<FlowLaunchCall, Name>> {
  const picked: Partial<Pick<FlowLaunchCall, Name>> = {};
  for (const name of names) {
    if (call?.[name] !== undefined) picked[name] = call[name];
  }
  return picked;
}

/**
 * The browser context options a flow passed to `launch()`. None of them names
 * the run's video or HAR recording, so merging them never switches it off.
 */
export function contextOptions(
  call: FlowLaunchCall | undefined,
): FlowContextOptions {
  const viewport = call?.viewport;
  return {
    ...pickDefined(call, contextOptionNames),
    ...(viewport !== undefined ? { viewport } : {}),
  };
}

/**
 * Browser launch options: the flow's, then the run's own choices on top —
 * headless (the --headed flag), an explicit executable path, and a non-zero
 * --slow-mo. A flow's slowMo applies when the run sets none.
 */
export function launchOptions(
  run: BrowserLaunchOptions,
  call: FlowLaunchCall | undefined,
): BrowserLaunchOptions & FlowLaunchOptions {
  const flowSlowMo = call?.slowMo;
  const executablePath = run.executablePath ?? call?.executablePath;
  return {
    ...pickDefined(call, launchOptionNames),
    headless: run.headless,
    slowMo:
      run.slowMo > 0 || flowSlowMo === undefined ? run.slowMo : flowSlowMo,
    ...(executablePath !== undefined ? { executablePath } : {}),
  };
}
