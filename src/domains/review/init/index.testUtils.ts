import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { makeCtx } from "~/shell/commandContext.testUtils.js";
import { makeDefaultFs } from "~/shell/fs.js";
import { defaultSpawn, type SpawnFn } from "~/shell/spawn.js";

import type { ReviewInitDeps } from "./index.js";

export type FakeGitHub = {
  environments: Record<string, string[]>;
  closedToAll: string[];
  secrets: string[];
  changed: { input: string; line: string }[];
  isSignedOut: boolean;
  refuses: string | undefined;
  pullRequests: { state: "OPEN" | "MERGED"; url: string }[];
  /** What `gh` was asked to create, one entry per pull request. */
  created: { args: string[]; body: string }[];
};

const answer = (stdout: string, exitCode = 0) => ({
  exitCode,
  stderr: "",
  stdout,
});

/** Real git, and a `gh` and agent CLIs that never leave this process. */
function makeSpawn(github: FakeGitHub): SpawnFn {
  return async (command, args, options) => {
    if (command === "git") return defaultSpawn(command, args, options);
    if (command !== "gh" || github.isSignedOut) return answer("", 1);
    const line = args.join(" ");
    if (line.startsWith("repo view")) return answer('{"visibility":"PRIVATE"}');
    if (line.startsWith("secret list")) {
      const names = args.includes("--env")
        ? github.environments[args[args.indexOf("--env") + 1] ?? ""]
        : github.secrets;
      if (names === undefined) return answer("", 1);
      return answer(JSON.stringify(names.map((name) => ({ name }))));
    }
    if (line.startsWith("api -X")) {
      github.changed.push({ input: options.stdin ?? "", line: `gh ${line}` });
      const { refuses } = github;
      return refuses === undefined
        ? answer("{}")
        : { exitCode: 1, stderr: refuses, stdout: "" };
    }
    const [, environment] = /\/environments\/([^/ ]+)/.exec(line) ?? [];
    if (environment !== undefined && environment in github.environments) {
      const isClosed = github.closedToAll.includes(environment);
      return answer(
        line.includes("total_count") ? (isClosed ? "0" : "1") : "true",
      );
    }
    if (line.startsWith("pr view"))
      return answer(`${github.created[0]?.body ?? ""}\n`);
    if (line.startsWith("pr edit")) {
      const [created] = github.created;
      if (created) created.body = options.stdin ?? "";
      return answer("");
    }
    if (line.startsWith("pr list"))
      return answer(JSON.stringify(github.pullRequests));
    if (line.startsWith("pr create")) {
      github.created.push({ args, body: options.stdin ?? "" });
      const url = "https://github.com/acme/widgets/pull/7";
      github.pullRequests = [{ state: "OPEN", url }];
      return answer(`${url}\n`);
    }
    return answer("", 1);
  };
}

/** A repository whose `origin` says GitHub and is really a folder next to it. */
export async function makeScratch(files: Record<string, string> = {}) {
  const base = await mkdtemp(join(tmpdir(), "review-init-test-"));
  const root = join(base, "work");
  const remote = join(base, "remote.git");
  const temp = join(base, "tmp");
  const git = async (...args: string[]) => {
    const done = await defaultSpawn("git", ["-C", root, ...args], {
      platform: process.platform,
    });
    if (done.exitCode !== 0) throw new Error(done.stderr);
    return done.stdout.trim();
  };
  const write = async (path: string, content: string) => {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  };
  await mkdir(temp, { recursive: true });
  for (const [directory, bare] of [
    [root, []],
    [remote, ["--bare"]],
  ] as const)
    await defaultSpawn(
      "git",
      ["init", "-q", "-b", "main", ...bare, directory],
      {
        platform: process.platform,
      },
    );
  for (const [key, value] of [
    ["user.email", "test@example.com"],
    ["user.name", "Test"],
    ["commit.gpgsign", "false"],
    ["core.hooksPath", "/dev/null"],
    [`url.${remote}.insteadOf`, "https://github.com/acme/widgets.git"],
  ] as const)
    await git("config", key, value);
  await git("remote", "add", "origin", "https://github.com/acme/widgets.git");
  for (const [path, content] of Object.entries({
    "src/billing/charge.ts": "export const x = 1;\n",
    ...files,
  }))
    await write(path, content);
  await git("add", "-A");
  await git("commit", "-qm", "init");
  await git("push", "-q", "origin", "main");

  const github: FakeGitHub = {
    changed: [],
    created: [],
    closedToAll: [],
    environments: {},
    isSignedOut: false,
    pullRequests: [],
    refuses: undefined,
    secrets: [],
  };
  const deps: ReviewInitDeps = {
    cliVersion: "2.30.0",
    cwd: root,
    platform: process.platform,
    spawn: makeSpawn(github),
    spawnAttached: (command, args) => {
      github.changed.push({ input: "", line: [command, ...args].join(" ") });
      return Promise.resolve(0);
    },
    tempDir: temp,
  };
  return {
    ctx: makeCtx("human", { fs: makeDefaultFs() }),
    deps,
    git,
    github,
    remove: () => rm(base, { force: true, recursive: true }),
    root,
    temp,
    write,
  };
}
