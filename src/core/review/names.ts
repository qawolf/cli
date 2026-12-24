/** The workflow's file name. Apex checks it before it gives out an app token, so it can't change alone. */
export const reviewWorkflowFileName = "qawolf-code-review.yml";
export const reviewWorkflowPath = `.github/workflows/${reviewWorkflowFileName}`;
export const reviewSkillPath = ".agents/skills/code-review/SKILL.md";
export const reviewCheckName = "QA Wolf Code Review";
export const mergeTokenName = "QAWOLF_MERGE_TOKEN";
export const laneLabels = { fast: "fast lane", slow: "slow lane" } as const;

export const reviewApps = ["qa-wolf-code", "qa-wolf"] as const;
export type ReviewApp = (typeof reviewApps)[number];
export const isReviewApp = (slug: string): slug is ReviewApp =>
  reviewApps.some((app) => app === slug);
export const reviewAppNames: Record<ReviewApp, string> = {
  "qa-wolf": "QA Wolf",
  "qa-wolf-code": "QA Wolf Code",
};

export const reviewAppIds: Record<ReviewApp, number> = {
  "qa-wolf": 65579,
  "qa-wolf-code": 5726537,
};

/** Every login this review can post as. State is read only from comments these wrote. */
export const reviewBotLogins: readonly string[] = [
  "qa-wolf-code[bot]",
  "qa-wolf[bot]",
  "github-actions[bot]",
];

export const maxFixPasses = 2;
export const maxPlacesToLook = 3;
export const maxRulesInEvidence = 8;

/** On every pull request that taught a lesson, so the lessons can be found again with one query. */
export const lessonLabel = "review lesson";
export const lessonBranchPrefix = "qawolf/review-lesson-";
export const learnedHeading = "## Learned from our pull requests";
/** How many pull requests have to teach the same lesson before the team is asked. */
export const pullRequestsForLesson = 3;
export const maxOpenLessons = 5;
