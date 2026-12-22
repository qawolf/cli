import { posix } from "node:path";

/** A file's text, or where a symbolic link points. */
export type FakeTree = Record<string, string | { link: string }>;

function answerExpression(tree: FakeTree, expression: string) {
  const path = expression.replace(/^[^:]*:/, "");
  const file = tree[path];
  if (file !== undefined)
    return { text: typeof file === "string" ? file : file.link };
  const inFolder = Object.entries(tree).filter(
    ([name]) => posix.dirname(name) === (path || "."),
  );
  const isFolder = Object.keys(tree).some((name) =>
    name.startsWith(`${path}/`),
  );
  if (!isFolder && path !== "") return undefined;
  return {
    entries: inFolder.map(([name, one]) => ({
      mode: typeof one === "string" ? 0o100644 : 0o120000,
      name: posix.basename(name),
    })),
  };
}

/** Answers `folder` and `part…` as GitHub does, which never looks through a link. */
export function answerObjects(
  tree: FakeTree,
  variables: Record<string, unknown>,
) {
  return Object.fromEntries(
    Object.entries(variables)
      .filter(([name]) => /^(folder|part\d+)$/.test(name))
      .map(([name, expression]) => [
        name,
        answerExpression(tree, String(expression)),
      ]),
  );
}
