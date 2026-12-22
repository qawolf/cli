export type OwnerRule = {
  matches: (path: string) => boolean;
  owners: string[];
};

const globPart = /\*\*\/|\*\*|\*|\?|[^*?]+/g;

function sourceOf(glob: string): string {
  return glob.replace(globPart, (part) => {
    if (part === "**/") return "(?:.*/)?";
    if (part === "**") return ".*";
    if (part === "*") return "[^/]*";
    if (part === "?") return "[^/]";
    return part.replace(/[\\^$.+()[\]{}|]/g, "\\$&");
  });
}

/** Matches paths the way a line of CODEOWNERS does. */
export function makeMatcher(pattern: string): (path: string) => boolean {
  const isAnchored = /\/./.test(pattern);
  const glob = pattern.replace(/^\//, "").replace(/\/$/, "");
  // `docs` and `docs/` own everything below. `docs/*` owns only what is in it.
  const below = pattern.endsWith("/")
    ? "/.*"
    : pattern.endsWith("/*")
      ? ""
      : "(?:/.*)?";
  const regex = new RegExp(
    `^${isAnchored ? "" : "(?:.*/)?"}${sourceOf(glob)}${below}$`,
  );
  return (path) => regex.test(path);
}

/**
 * GitHub's CODEOWNERS. Owners given by email are left out, because a review
 * can't be requested from one. GitLab's section headings are skipped.
 */
export function parseCodeowners(text: string): OwnerRule[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const words = line.match(/(?:\\.|[^\s\\])+/g) ?? [];
    const [pattern, ...others] = words;
    if (pattern === undefined || /^(#|\^?\[)/.test(pattern)) return [];
    const comment = others.findIndex((word) => word.startsWith("#"));
    const owners = (comment === -1 ? others : others.slice(0, comment))
      .filter((word) => /^@[\w.-]+(\/[\w.-]+)?$/.test(word))
      .map((word) => word.slice(1));
    return [{ matches: makeMatcher(pattern.replace(/\\(.)/g, "$1")), owners }];
  });
}

/** The last rule that matches wins, and one with no owners means nobody. */
export function ownersOf(rules: readonly OwnerRule[], path: string): string[] {
  return rules.findLast(({ matches }) => matches(path))?.owners ?? [];
}

/** Whoever owns the most of the changed files comes first. */
export function rankOwners(
  rules: readonly OwnerRule[],
  paths: readonly string[],
  isPreferredInATie: (owner: string) => boolean = () => false,
): string[] {
  const counts = new Map<string, number>();
  for (const path of paths)
    for (const owner of ownersOf(rules, path))
      counts.set(owner, (counts.get(owner) ?? 0) + 1);
  return [...counts]
    .toSorted(
      ([a, countOfA], [b, countOfB]) =>
        countOfB - countOfA ||
        Number(isPreferredInATie(b)) - Number(isPreferredInATie(a)),
    )
    .map(([owner]) => owner);
}
