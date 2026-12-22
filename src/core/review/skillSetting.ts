export type SkillSetting =
  | "agent"
  | "always-slow"
  | "auto-fix"
  | "auto-merge"
  | "model"
  | "reasoning";

const frontmatterPattern = /^---\r?\n([\s\S]*?)\r?\n---/;

function findLine(skill: string, name: SkillSetting): string | undefined {
  const frontmatter = frontmatterPattern.exec(skill)?.[1] ?? "";
  return frontmatter
    .split(/\r?\n/)
    .find((one) => /^\s/.test(one) && one.trimStart().startsWith(`${name}:`));
}

export function readSkillSetting(skill: string, name: SkillSetting): string {
  const value = (findLine(skill, name) ?? "")
    .trim()
    .slice(name.length + 1)
    .trim();
  const quoted = /^(["'])(.*?)\1\s*(?:#.*)?$/.exec(value);
  return quoted?.[2] ?? value.replace(/(^|\s+)#.*$/, "");
}

export function replaceSkillSetting({
  name,
  skill,
  value,
}: {
  name: SkillSetting;
  skill: string;
  value: string;
}): string {
  const line = findLine(skill, name);
  if (line === undefined || readSkillSetting(skill, name) === value)
    return skill;
  const indent = /^\s*/.exec(line)?.[0] ?? "";
  return skill.replace(frontmatterPattern, (frontmatter) =>
    frontmatter.replace(line, () => `${indent}${name}: "${value}"`),
  );
}
