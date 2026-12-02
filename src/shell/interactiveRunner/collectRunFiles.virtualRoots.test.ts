import { afterEach, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { makeDefaultFs } from "~/shell/fs.js";

import { collectRunFiles } from "./collectRunFiles.js";

const workspaces: string[] = [];

afterEach(() => {
  for (const root of workspaces.splice(0))
    rmSync(root, { force: true, recursive: true });
});

async function pathsOf(options: {
  files: Record<string, string>;
  roots: readonly string[];
  virtualRoots: Record<string, string>;
}) {
  const cwd = mkdtempSync(join(tmpdir(), "qawolf-collect-"));
  workspaces.push(cwd);
  for (const [path, content] of Object.entries(options.files)) {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), content);
  }
  const collected = await collectRunFiles({
    cwd,
    fs: makeDefaultFs(),
    roots: options.roots,
    virtualRoots: options.virtualRoots,
  });
  return Object.keys(collected.files).sort();
}

// A snippet is sent as code, so what it imports travels and it does not.
describe("collectRunFiles, virtual roots", () => {
  it("follows a virtual root's imports without shipping it", async () => {
    expect(
      await pathsOf({
        files: {
          "package.json": "{}",
          "src/lib/register-pages.ts": 'import "../pages/login";',
          "src/pages/login.ts": "export const login = 1;",
          "src/pages/never.ts": "export const never = 1;",
        },
        roots: [],
        virtualRoots: {
          "src/snippet.ts": "await import('./lib/register-pages.ts');",
        },
      }),
    ).toEqual([
      "package.json",
      "src/lib/register-pages.ts",
      "src/pages/login.ts",
    ]);
  });

  it("walks a virtual root beside a real one, through an alias", async () => {
    expect(
      await pathsOf({
        files: {
          "package.json": "{}",
          "src/flows/checkout.flow.ts": "export default {};",
          "src/pages/login.ts": "export const login = 1;",
          "tsconfig.json": '{"compilerOptions":{"paths":{"~/*":["src/*"]}}}',
        },
        roots: ["src/flows/checkout.flow.ts"],
        virtualRoots: { "src/snippet.ts": "await import('~/pages/login');" },
      }),
    ).toEqual([
      "package.json",
      "src/flows/checkout.flow.ts",
      "src/pages/login.ts",
      "tsconfig.json",
    ]);
  });

  it("still ships a real file at the virtual root's path, and its imports", async () => {
    expect(
      await pathsOf({
        files: {
          "package.json": "{}",
          "src/context.ts": 'import "./snippet";',
          "src/direct.ts": "export const direct = 1;",
          "src/helper.ts": "export const helper = 1;",
          "src/snippet.ts": 'import "./helper";',
        },
        roots: ["src/context.ts"],
        virtualRoots: { "src/snippet.ts": "await import('./direct.ts');" },
      }),
    ).toEqual([
      "package.json",
      "src/context.ts",
      "src/direct.ts",
      "src/helper.ts",
      "src/snippet.ts",
    ]);
  });
});
