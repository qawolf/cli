import { makeMatcher } from "./codeowners.js";
import { reviewSkillPath } from "./names.js";
import type { Lane } from "./result.js";
import { readSkillSetting } from "./skillSetting.js";

type AlwaysSlowRule = { matches: (path: string) => boolean; reason: string };

const alwaysSlowRules: AlwaysSlowRule[] = [
  {
    matches: (path) => /^\.github($|\/(workflows|actions)(\/|$))/.test(path),
    reason: "It changes a workflow.",
  },
  {
    matches: (path) =>
      /^(\.gitlab-ci\.ya?ml$|\.gitlab($|\/ci(\/|$)))/.test(path),
    reason: "It changes a workflow.",
  },
  {
    matches: (path) => /^(\.github\/|docs\/)?CODEOWNERS$/.test(path),
    reason: "It changes who owns the code.",
  },
  {
    matches: (path) =>
      path.startsWith(reviewSkillPath.replace(/SKILL\.md$/, "")) ||
      // A folder above it that becomes a link to another one.
      reviewSkillPath.startsWith(`${path}/`) ||
      /(^|\/)(AGENTS|CLAUDE)\.md$/.test(path),
    reason: "It changes the rules this review follows.",
  },
  {
    // These can run commands or add tools in the job that holds the agent's key.
    matches: (path) =>
      /^(\.codex(\/|$)|\.claude($|\/(settings[^/]*\.json$|hooks(\/|$)))|\.cursor($|\/[^/]+\.json$)|\.mcp\.json$)/.test(
        path,
      ),
    reason: "It changes the settings of the agent that reviews.",
  },
];

/**
 * The team's own list, from the review skill's frontmatter, for paths that no
 * pull request may talk its way out of. Each one matches like a line of
 * CODEOWNERS:
 *
 *     metadata:
 *       always-slow: "/src/billing/ *.sql"
 */
export function readAlwaysSlow(skill: string): string[] {
  return readSkillSetting(skill, "always-slow")
    .split(/[\s,]+/)
    .filter((pattern) => pattern !== "");
}

/** Why a change to these files is Slow whatever the agent says. Undefined when it isn't. */
export function whyAlwaysSlow(
  paths: readonly string[],
  alwaysSlow: readonly string[] = [],
  skillPaths: readonly string[] = [],
): Pick<LaneDecision, "file" | "reason"> | undefined {
  const rule = alwaysSlowRules.find(({ matches }) => paths.some(matches));
  if (rule) return { reason: rule.reason };
  if (skillPaths.some((pattern) => paths.some(makeMatcher(pattern))))
    return { reason: "It changes the rules this review follows." };
  const pattern = alwaysSlow.find((one) => paths.some(makeMatcher(one)));
  return pattern === undefined
    ? undefined
    : {
        file: reviewSkillPath,
        reason: `Your review skill always puts \`${pattern}\` here.`,
      };
}

export type LaneDecision = {
  file?: string | undefined;
  lane: Lane;
  reason: string;
};

/**
 * Text in a pull request can talk an agent into the Fast lane. So a change to
 * what this review itself rests on is Slow whatever the agent says. Every other
 * rule is the team's, in the review skill. Pass both names of a renamed file.
 */
export function decideLane({
  agentLane,
  agentReason,
  alwaysSlow = [],
  changedPaths,
  skillPaths = [],
}: {
  agentLane: Lane;
  agentReason: string;
  /** From `readAlwaysSlow`. */
  alwaysSlow?: readonly string[];
  changedPaths: readonly string[];
  /** Paths protected because the review skill is behind a link. */
  skillPaths?: readonly string[];
}): LaneDecision {
  if (agentLane === "slow") return { lane: "slow", reason: agentReason };
  const why = whyAlwaysSlow(changedPaths, alwaysSlow, skillPaths);
  return why === undefined
    ? { lane: "fast", reason: agentReason }
    : { lane: "slow", ...why };
}
