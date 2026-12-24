import { join } from "node:path";

import type { Fs } from "~/shell/fs.js";

import { followLinks } from "./followLinks.js";
import type { Repository } from "./readRepository.js";
import { gitIn, type ToolDeps } from "./tools.js";

/** The repository's files, as one commit or as the current checkout has them. */
export type Source = {
  files: string[];
  read: (path: string) => Promise<string | undefined>;
  /** Where a write to `path` really lands, when a folder on the way is a link. */
  resolve: (path: string) => string;
};

export async function commitSource(
  deps: ToolDeps,
  { root }: Repository,
  ref: string,
): Promise<Source> {
  const git = gitIn(deps, root);
  const tree = await git(["ls-tree", "-r", "-z", ref]);
  const entries = tree.stdout.split("\0").flatMap((entry) => {
    const [facts = "", path] = entry.split("\t");
    return path ? [{ isLink: facts.startsWith("120000"), path }] : [];
  });
  const links = new Map<string, string>();
  for (const { isLink, path } of entries)
    if (isLink) {
      const target = await git(["show", `${ref}:${path}`]);
      const isAbsolute = /^(\/|[A-Za-z]:)/.test(target.stdout);
      if (!isAbsolute) links.set(path, target.stdout);
    }
  // A link out of the repository is left to fail loudly at the write.
  const resolve = (path: string) => followLinks({ links, path }) ?? path;
  const files = entries.map(({ path }) => path);
  const tracked = new Set(files);
  return {
    files,
    async read(path) {
      const real = resolve(path);
      if (!tracked.has(real)) return undefined;
      return (await git(["show", `${ref}:${real}`])).stdout;
    },
    resolve,
  };
}

export async function checkoutSource(
  deps: ToolDeps,
  { root }: Repository,
  fs: Fs,
): Promise<Source> {
  const listed = await gitIn(
    deps,
    root,
  )(["ls-files", "-z", "--cached", "--others", "--exclude-standard"]);
  return {
    files: listed.stdout.split("\0").filter(Boolean),
    async read(path) {
      const full = join(root, path);
      return (await fs.pathExists(full)) ? fs.readFile(full) : undefined;
    },
    // The file system follows links by itself.
    resolve: (path) => path,
  };
}
