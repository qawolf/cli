import { publicContractsV1 } from "@qawolf/api-contracts/v1";
import { afterEach, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { exitCodes } from "~/shell/exit.js";
import { makeDefaultFs } from "~/shell/fs.js";
import { collectRunFiles } from "~/shell/interactiveRunner/collectRunFiles.js";

import { makeAuthCtx, makeTestDeps } from "./deps.testUtils.js";
import { handleRunnerExec } from "./evaluateSnippet.js";

const evaluated = { outcome: "evaluated" as const, result: "success" as const };

const workspaces: string[] = [];

afterEach(() => {
  for (const root of workspaces.splice(0))
    rmSync(root, { force: true, recursive: true });
});

const project = {
  "package.json": "{}",
  // Named where the snippet is resolved from, so masking it would show.
  "src/__qawolf_snippet.ts": 'import "./pages/helper";',
  "src/lib/register-pages.ts": 'import "../pages/login";',
  "src/pages/checkout.ts": "export const checkout = 1;",
  "src/pages/context.ts": 'import "../__qawolf_snippet";',
  "src/pages/helper.ts": "export const helper = 1;",
  "src/pages/login.ts": "export const login = 1;",
  "src/pages/never.ts": "export const never = 1;",
};

// The real collector over a real directory: what is under test is which files
// of a project a snippet's own imports make travel.
function makeProjectDeps(snippet: string) {
  const cwd = mkdtempSync(join(tmpdir(), "qawolf-snippet-"));
  workspaces.push(cwd);
  for (const [path, content] of Object.entries(project)) {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), content);
  }
  return makeTestDeps({
    collectRunFiles: (roots, virtualRoots) =>
      collectRunFiles({
        cwd,
        fs: makeDefaultFs(),
        roots,
        ...(virtualRoots === undefined ? {} : { virtualRoots }),
      }),
    cwd,
    readStdin: async () => snippet,
  });
}

async function exec(contextFile: string | undefined, snippet: string) {
  const { callPublicApi, ctx } = makeAuthCtx();
  callPublicApi.mockResolvedValue({ ok: true, value: evaluated });
  const result = await handleRunnerExec(
    ctx,
    { contextFile, runner: "ci", source: "-" },
    makeProjectDeps(snippet),
  );
  expect(result).toBeUndefined();
  expect(callPublicApi.mock.calls[0]?.[0]).toBe(
    publicContractsV1.runner.evaluateSnippet,
  );
  return callPublicApi.mock.calls[0]?.[1] as {
    filePath?: string;
    files?: Record<string, string>;
  };
}

const importsPages = "await import('./lib/register-pages.ts');";

describe("handleRunnerExec, a snippet's own imports", () => {
  it("ship without --file, resolved from src/", async () => {
    const sent = await exec(undefined, importsPages);

    expect(sent.filePath).toBeUndefined();
    expect(Object.keys(sent.files ?? {}).sort()).toEqual([
      "package.json",
      "src/lib/register-pages.ts",
      "src/pages/login.ts",
    ]);
  });

  it("ship beside the --file scope", async () => {
    const sent = await exec("src/pages/checkout.ts", importsPages);

    expect(sent.filePath).toBe("src/pages/checkout.ts");
    expect(Object.keys(sent.files ?? {}).sort()).toEqual([
      "package.json",
      "src/lib/register-pages.ts",
      "src/pages/checkout.ts",
      "src/pages/login.ts",
    ]);
  });

  it("leave a real file named like the snippet in the --file scope", async () => {
    const sent = await exec("src/pages/context.ts", importsPages);

    expect(Object.keys(sent.files ?? {}).sort()).toEqual([
      "package.json",
      "src/__qawolf_snippet.ts",
      "src/lib/register-pages.ts",
      "src/pages/context.ts",
      "src/pages/helper.ts",
      "src/pages/login.ts",
    ]);
  });

  it("carry nothing when the snippet imports nothing of the project", async () => {
    const sent = await exec(undefined, "await import('dayjs');");

    expect(sent).not.toHaveProperty("files");
    expect(sent).not.toHaveProperty("filePath");
  });

  it("do not walk the project for a snippet with no import", async () => {
    const { callPublicApi, ctx } = makeAuthCtx();
    callPublicApi.mockResolvedValue({ ok: true, value: evaluated });

    const result = await handleRunnerExec(
      ctx,
      { contextFile: undefined, runner: "ci", source: "-" },
      makeTestDeps({
        collectRunFiles: () => Promise.reject(Error("walked")),
        readStdin: async () => "console.log(await page.title())",
      }),
    );

    expect(result).toBeUndefined();
    expect(callPublicApi.mock.calls[0]?.[1]).toEqual({
      code: "console.log(await page.title())",
      id: "ci",
    });
  });

  it("stop before the request on an import that matches no file", async () => {
    const { callPublicApi, ctx } = makeAuthCtx();

    const result = await handleRunnerExec(
      ctx,
      { contextFile: undefined, runner: "ci", source: "-" },
      makeProjectDeps("await import('./src/pages/login.ts');"),
    );

    expect(result).toMatchObject({ exitCode: exitCodes.invalidArgs });
    expect(result?.error).toContain('"./src/pages/login.ts"');
    expect(callPublicApi).not.toHaveBeenCalled();
  });
});
