export function readSkillSetting(
  skill: string,
  name: "always-slow" | "auto-fix",
): string {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(skill)?.[1] ?? "";
  const line = frontmatter
    .split(/\r?\n/)
    .find((one) => /^\s/.test(one) && one.trimStart().startsWith(`${name}:`));
  const value = (line ?? "")
    .trim()
    .slice(name.length + 1)
    .trim();
  const quoted = /^(["'])(.*?)\1\s*(?:#.*)?$/.exec(value);
  return quoted?.[2] ?? value.replace(/(^|\s+)#.*$/, "");
}
