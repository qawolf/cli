import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";

import { reviewInitMessages } from "~/core/messages/reviewInit.js";
import type { Fs } from "~/shell/fs.js";
import type { SignalRegistry } from "~/shell/signals/createSignalRegistry.js";

import type { Plan } from "./buildPlan.js";
import type { Repository } from "./readRepository.js";
import {
  gitIn,
  InitFailure,
  type ToolDeps,
  withoutCredentials,
} from "./tools.js";

/**
 * Commits the files on top of `base` in a worktree of its own and pushes that
 * as `branch`. The person's checkout, index and branches are never touched.
 */
export async function pushSetupCommit({
  base,
  branch,
  deps,
  fs,
  message,
  repository: { remote, root },
  signals,
  tempDir,
  writes,
}: {
  base: string;
  branch: string;
  deps: ToolDeps;
  fs: Fs;
  message: string;
  repository: Repository;
  signals: SignalRegistry;
  tempDir: string;
  writes: Plan["writes"];
}): Promise<void> {
  const folder = join(tempDir, `qawolf-review-init-${randomUUID()}`);
  const git = gitIn(deps, root);
  const inFolder = gitIn(deps, folder);
  const cleanUp = async () => {
    await git(["worktree", "remove", "--force", folder]);
    await fs.rm(folder, { force: true, recursive: true });
  };
  const unregister = signals.register(cleanUp);
  const must = async (
    step: Promise<{ exitCode: number; stderr: string; stdout: string }>,
    failure: (reason: string) => string,
  ) => {
    const done = await step;
    if (done.exitCode !== 0)
      throw new InitFailure(
        failure(withoutCredentials(done.stderr || done.stdout)),
      );
  };
  try {
    // Nothing is checked out, so no hook or filter runs and a big repository costs nothing.
    await must(
      git(["worktree", "add", "--detach", "--no-checkout", folder, base]),
      reviewInitMessages.commitFailed,
    );
    await must(
      inFolder(["read-tree", "HEAD"]),
      reviewInitMessages.commitFailed,
    );
    for (const { content, path } of writes) {
      await fs.mkdir(dirname(join(folder, path)), { recursive: true });
      await fs.writeFile(join(folder, path), content);
    }
    // `update-index` adds these even where .gitignore or a sparse checkout would not.
    await must(
      inFolder(["update-index", "--add", "--", ...writes.map((w) => w.path)]),
      reviewInitMessages.commitFailed,
    );
    // The team's hooks check code, and would find none of it here.
    await must(
      inFolder(["commit", "--no-verify", "--message", message]),
      reviewInitMessages.commitFailed,
    );
    await must(
      inFolder(["push", "--no-verify", remote, `HEAD:refs/heads/${branch}`]),
      reviewInitMessages.branchNotPushed,
    );
  } finally {
    unregister();
    await cleanUp();
  }
}
