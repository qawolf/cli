import { describe, expect, it } from "bun:test";
import { createLaunch } from "./createLaunch.js";
import {
  makeBrowser,
  makeContext,
} from "./web/createWebLaunchContext.fixtures.js";
import type { BrowserDep } from "./web/types.js";
import { makeNoopSignals } from "~/shell/signals/createSignalRegistry.fixtures.js";

function recordingDep() {
  const calls: {
    launch: Record<string, unknown>[];
    persistent: Record<string, unknown>[];
    newContext: Record<string, unknown>[];
  } = { launch: [], persistent: [], newContext: [] };
  const ctx = makeContext();
  const browser = makeBrowser(ctx);
  browser.newContext = async (opts) => {
    calls.newContext.push({ ...opts });
    return ctx;
  };
  const dep: BrowserDep = {
    launch: async (opts) => {
      calls.launch.push({ ...opts });
      return browser;
    },
    launchPersistentContext: async (_dir, opts) => {
      calls.persistent.push({ ...opts });
      return ctx;
    },
  };
  return { dep, calls };
}

function launchWith(
  dep: BrowserDep,
  run: { headless?: boolean; slowMo?: number; executablePath?: string } = {},
) {
  return createLaunch({
    browsers: { chromium: dep, firefox: dep, webkit: dep },
    contextSetup: {
      recordVideo: { dir: "/out/video", size: { width: 1280, height: 720 } },
    },
    launchBrowserOpts: {
      headless: run.headless ?? true,
      slowMo: run.slowMo ?? 0,
      ...(run.executablePath !== undefined
        ? { executablePath: run.executablePath }
        : {}),
    },
    signals: makeNoopSignals(),
    timeout: 30_000,
  });
}

const proxy = {
  server: "http://proxy.test:3129",
  username: "u",
  password: "p",
};

describe("createLaunch passes the flow's launch() options to the browser", () => {
  it("gives a persistent context the flow's args, proxy, channel, timezone and locale", async () => {
    const { dep, calls } = recordingDep();
    const { launch, cleanup } = launchWith(dep);

    await launch({
      persistentContext: true,
      args: [
        "--load-extension=/ext",
        "--disable-blink-features=AutomationControlled",
      ],
      channel: "chrome",
      proxy,
      timezoneId: "America/New_York",
      locale: "en-US",
    });
    await cleanup();

    expect(calls.persistent[0]).toMatchObject({
      args: [
        "--load-extension=/ext",
        "--disable-blink-features=AutomationControlled",
      ],
      channel: "chrome",
      proxy,
      timezoneId: "America/New_York",
      locale: "en-US",
    });
  });

  it("keeps the run's headless choice and video recording over the flow's", async () => {
    const { dep, calls } = recordingDep();
    const { launch, cleanup } = launchWith(dep, { headless: true });

    await launch({
      persistentContext: true,
      headless: false,
      viewport: { width: 800, height: 600 },
    });
    await cleanup();

    expect(calls.persistent[0]).toMatchObject({
      headless: true,
      viewport: { width: 800, height: 600 },
      recordVideo: { dir: "/out/video", size: { width: 1280, height: 720 } },
    });
  });

  it("uses the flow's slowMo unless the run sets its own", async () => {
    const flowFirst = recordingDep();
    const first = launchWith(flowFirst.dep, { slowMo: 0 });
    await first.launch({ persistentContext: true, slowMo: 700 });
    await first.cleanup();

    const runFirst = recordingDep();
    const second = launchWith(runFirst.dep, { slowMo: 250 });
    await second.launch({ persistentContext: true, slowMo: 700 });
    await second.cleanup();

    expect(flowFirst.calls.persistent[0]?.["slowMo"]).toBe(700);
    expect(runFirst.calls.persistent[0]?.["slowMo"]).toBe(250);
  });

  it("splits a non-persistent launch into browser options and context options", async () => {
    const { dep, calls } = recordingDep();
    const { launch, cleanup } = launchWith(dep);

    await launch({
      args: ["--disable-http2"],
      proxy,
      timezoneId: "America/Denver",
    });
    await cleanup();

    expect(calls.launch[0]).toMatchObject({
      args: ["--disable-http2"],
      proxy,
      headless: true,
    });
    expect(calls.launch[0]).not.toHaveProperty("timezoneId");
    expect(calls.newContext[0]).toMatchObject({
      proxy,
      timezoneId: "America/Denver",
    });
  });
});
