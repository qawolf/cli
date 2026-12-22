export type RepositoryFacts = {
  /** Files that hold the team's rules for code, such as AGENTS.md. */
  ruleFiles: string[];
  /** Review skills the team already has. */
  reviewSkills: string[];
  /** The linters and formatters with a config file. */
  linters: string[];
};

const linterConfigs: [RegExp, string][] = [
  [/(^|\/)(eslint\.config\.[cm]?[jt]s|\.eslintrc(\.\w+)?)$/, "ESLint"],
  [/(^|\/)\.?oxlintrc\.json$/, "Oxlint"],
  [/(^|\/)biome\.jsonc?$/, "Biome"],
  [/(^|\/)(\.prettierrc(\.\w+)?|prettier\.config\.[cm]?[jt]s)$/, "Prettier"],
  [/(^|\/)\.?oxfmtrc\.jsonc?$/, "oxfmt"],
  [/(^|\/)\.?ruff\.toml$/, "Ruff"],
  [/(^|\/)\.rubocop\.yml$/, "RuboCop"],
  [/(^|\/)\.golangci\.ya?ml$/, "golangci-lint"],
];

export function readRepositoryFacts(files: readonly string[]): RepositoryFacts {
  const tracked = new Set(files);
  return {
    linters: linterConfigs.flatMap(([config, name]) =>
      files.some((file) => config.test(file)) ? [name] : [],
    ),
    reviewSkills: files
      .filter((file) =>
        /^\.(agents|claude)\/skills\/[\w.-]*review[\w.-]*\/SKILL\.md$/.test(
          file,
        ),
      )
      .toSorted(),
    ruleFiles: ["AGENTS.md", "CLAUDE.md", "CONTRIBUTING.md"].filter((file) =>
      tracked.has(file),
    ),
  };
}
