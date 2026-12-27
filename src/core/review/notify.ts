import { makeMatcher } from "./codeowners.js";
import { listSome } from "./listSome.js";
import { isSameHandle } from "./sameHandle.js";

type NotifyRule = {
  handles: readonly string[];
  note: string;
  patterns: readonly string[];
};

export type Notify = {
  rules: readonly NotifyRule[];
  unreadLines: readonly string[];
};

export type Notice = { about: readonly string[]; handle: string };

const sectionPattern =
  /^#{2,4}[ \t]+notify[ \t]*$([\s\S]*?)(?=^#{1,4}[ \t]|(?![\s\S]))/im;
const linePattern = /^((?:`[^`]+`[\s,]*)+):?\s*(.*)$/;
const handlePattern = /@([\w-]+(?:\/[\w-]+)?)/g;
const leadingHandles = /^(?:@[\w-]+(?:\/[\w-]+)?(?:\s*,\s*|\s+and\s+|\s*))+/;

function readLine(line: string): NotifyRule[] {
  const [, paths = "", rest = ""] = linePattern.exec(line) ?? [];
  const [names = ""] = leadingHandles.exec(rest) ?? [];
  if (names === "") return [];
  return [
    {
      handles: [...names.matchAll(handlePattern)].map(([, name = ""]) => name),
      note: rest.slice(names.length).replace(/^[\s.,:;]+|[\s.]+$/g, ""),
      patterns: [...paths.matchAll(/`([^`]+)`/g)].map(([, path = ""]) => path),
    },
  ];
}

export function readNotify(skill: string): Notify {
  const [, section = ""] = sectionPattern.exec(skill) ?? [];
  const lines = section
    .split(/\r?\n/)
    .filter((line) => /^\s*[-*]\s|[`@]/.test(line))
    .map((line) => line.replace(/^\s*(?:[-*]\s+)?/, "").trimEnd());
  return {
    rules: lines.flatMap(readLine),
    unreadLines: lines.filter((line) => readLine(line).length === 0),
  };
}

function describeMatch(
  { note, patterns }: NotifyRule,
  paths: readonly string[],
): string | undefined {
  const matching = patterns.filter((pattern) =>
    paths.some(makeMatcher(pattern)),
  );
  if (matching.length === 0) return undefined;
  const files = listSome(matching.map((pattern) => `\`${pattern}\``));
  return note === "" ? files : `${files}: ${note}`;
}

export function findNotices({
  author,
  paths,
  rules,
}: {
  author: string;
  paths: readonly string[];
  rules: readonly NotifyRule[];
}): Notice[] {
  const notices = new Map<string, { about: string[]; handle: string }>();
  for (const rule of rules) {
    const about = describeMatch(rule, paths);
    if (about === undefined) continue;
    for (const handle of rule.handles) {
      if (isSameHandle(handle, author)) continue;
      const key = handle.toLowerCase();
      const notice = notices.get(key) ?? { about: [], handle };
      notices.set(key, { ...notice, about: [...notice.about, about] });
    }
  }
  return [...notices.values()];
}
