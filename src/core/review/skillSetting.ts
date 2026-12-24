export type SkillSetting =
  | "agent"
  | "always-slow"
  | "auto-fix"
  | "auto-merge"
  | "comments"
  | "model"
  | "reasoning"
  | "skip";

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

const metadataPattern = /^metadata:[ \t]*(?:#.*)?(?:\r?\n[ \t]+\S.*)*$/m;

function addSetting(frontmatter: string, setting: string): string {
  if (metadataPattern.test(frontmatter))
    return frontmatter.replace(metadataPattern, (metadata) => {
      const indent = /\n([ \t]+)/.exec(metadata)?.[1] ?? "  ";
      return `${metadata}\n${indent}${setting}`;
    });
  if (/^metadata:/m.test(frontmatter)) return frontmatter;
  return frontmatter.replace(
    /\r?\n---$/,
    (end) => `\nmetadata:\n  ${setting}${end}`,
  );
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
  if (line !== undefined && readSkillSetting(skill, name) === value)
    return skill;
  const indent = /^\s*/.exec(line ?? "")?.[0] ?? "";
  return skill.replace(frontmatterPattern, (frontmatter) =>
    line === undefined
      ? addSetting(frontmatter, `${name}: "${value}"`)
      : frontmatter.replace(line, () => `${indent}${name}: "${value}"`),
  );
}
