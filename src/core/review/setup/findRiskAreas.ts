export type RiskArea = {
  /** What the paths look like they hold, in plain words. */
  what: string;
  paths: string[];
};

const folderKinds: { what: string; name: RegExp }[] = [
  {
    name: /^(billing|payments?|invoic(e|es|ing)|stripe|subscriptions?)$/i,
    what: "payments and billing",
  },
  {
    name: /^(auth|authn|authz|authentication|authorization|oauth|sso|permissions|rbac)$/i,
    what: "sign-in and access",
  },
  { name: /^migrations$/i, what: "changes to stored data" },
  {
    name: /^(infra|infrastructure|terraform|k8s|kubernetes|helm|pulumi)$/i,
    what: "infrastructure",
  },
];

/** A folder under one of these only looks like the real thing. */
const ignoredFolders =
  /^(\.agents|\.claude|\.github|__fixtures__|__mocks__|__tests__|build|coverage|dist|docs?|examples?|fixtures|node_modules|skills|testdata|tests?|third_party|vendor)$/i;

const maxPaths = 5;

function folderOfKind(
  path: string,
): { what: string; folder: string } | undefined {
  const folders = path.split("/").slice(0, -1);
  for (const [index, name] of folders.entries()) {
    if (ignoredFolders.test(name)) return undefined;
    const isRailsMigration = name === "migrate" && folders[index - 1] === "db";
    const kind = isRailsMigration
      ? { what: "changes to stored data" }
      : folderKinds.find((candidate) => candidate.name.test(name));
    if (kind)
      return {
        folder: `${folders.slice(0, index + 1).join("/")}/`,
        what: kind.what,
      };
  }
  return path.endsWith(".tf") && folders.length > 0
    ? { folder: `${folders.join("/")}/`, what: "infrastructure" }
    : undefined;
}

/** Keeps the outermost folders, and names them by their last part when there are too many to list. */
function shortList(folders: readonly string[]): string[] {
  const outer = folders.filter(
    (folder) =>
      !folders.some((other) => other !== folder && folder.startsWith(other)),
  );
  if (outer.length <= maxPaths) return outer.toSorted();
  const names = new Set(outer.map((folder) => folder.split("/").at(-2) ?? ""));
  return [...names].toSorted().map((name) => `**/${name}/`);
}

/** Lines of CODEOWNERS that give a path to a security team are a sure sign. Other owners say who, not how risky. */
function securityPaths(codeowners: string): string[] {
  return codeowners.split("\n").flatMap((line) => {
    const [pattern, ...owners] = line.replace(/#.*/, "").trim().split(/\s+/);
    const isSecurity = owners.some((owner) => /security/i.test(owner));
    return pattern && pattern !== "*" && isSecurity
      ? [pattern.replace(/^\//, "")]
      : [];
  });
}

export function findRiskAreas({
  codeowners,
  files,
}: {
  codeowners: string | undefined;
  files: readonly string[];
}): RiskArea[] {
  const found = files.flatMap((path) => folderOfKind(path) ?? []);
  const listed = folderKinds.map(({ what }) => ({
    paths: shortList([
      ...new Set(
        found.flatMap((hit) => (hit.what === what ? [hit.folder] : [])),
      ),
    ]),
    what,
  }));
  // A path a folder above already names would only be said twice.
  const isListed = (path: string) =>
    found.some(({ folder }) => `${path}/`.startsWith(folder));
  const areas = [
    ...listed,
    {
      paths: securityPaths(codeowners ?? "")
        .filter((path) => !isListed(path))
        .slice(0, maxPaths),
      what: "code a security team owns",
    },
  ];
  // A path goes into Markdown between backticks.
  return areas
    .map(({ paths, what }) => ({
      paths: paths.filter((path) => !/["\\`\p{Cc}]/u.test(path)),
      what,
    }))
    .filter(({ paths }) => paths.length > 0);
}
