import { reviewSkillPath } from "~/core/review/names.js";

const setInSkill = `Change it at the top of ${reviewSkillPath} on the default branch.`;

export const reviewPrepareMessages = {
  agentSettings: {
    cursorReasoning: (value: string) =>
      `Cursor takes its reasoning in the model's name, so \`reasoning: ${value}\` can't be used. Set it to default. ${setInSkill}`,
    customNeedsWorkflow: () =>
      `Your own command has to be in the workflow, so \`agent: custom\` can't be used here. Run \`qawolf review init --agent custom\`, or use codex, claude or cursor. ${setInSkill}`,
    unknownAgent: (value: string) =>
      `\`agent: ${value}\` isn't an agent the review knows. Use codex, claude or cursor. ${setInSkill}`,
    unusableModel: (value: string) =>
      `\`model: ${value}\` doesn't look like a model name. Use letters, numbers, dots, dashes, colons and slashes. ${setInSkill}`,
    unusableReasoning: (value: string) =>
      `\`reasoning: ${value}\` doesn't look like a level. Use one the agent knows, such as low, medium or high, or default. ${setInSkill}`,
  },
  badEvent: (path: string) =>
    `Couldn't read GitHub's event at ${path}. It is not JSON.`,
  baseNotFound: (base: string) =>
    `Couldn't find a commit both this branch and ${JSON.stringify(base)} come from. Check the name, and fetch it first if it is only on the remote.`,
  gitFailed: (what: string, detail: string) =>
    `Couldn't ${what}: ${detail === "" ? "git gave no reason." : detail}`,
  githubFailed: (what: string, status: number, message: string) =>
    [
      `Couldn't ${what} from GitHub${status === 0 ? "" : ` (HTTP ${String(status)})`}: ${message.replace(/\s+/g, " ")}`,
      ...(status === 401 || status === 403 || status === 404
        ? [
            "Check that the job has `contents: read` and `pull-requests: read`, and that GH_TOKEN is the workflow's token.",
          ]
        : []),
    ].join("\n"),
  headMoved: (commit: string) =>
    `Commit ${commit} is no longer on the pull request, so someone pushed over it while this was starting. The run for the new commit reviews it.`,
  skipped:
    "The review skill's skip setting names this pull request, so it gets no review.",
  kept: (commit: string) =>
    `Nothing changed in the pull request since its last review, so ${commit.slice(0, 7)} keeps that result and no agent runs.`,
  missingEnv: (names: readonly string[]) =>
    `Missing ${names.join(", ")}. This command runs inside GitHub Actions, in the workflow that QA Wolf's setup adds.`,
  nothingToDo: (reason: string) => `Nothing for the agent to do. ${reason}`,
  reviewsWith: (agent: string, model: string, reasoning: string) =>
    `${agent} reviews with ${model} and ${reasoning || "its default"} reasoning.`,
  ready: (what: string, commit: string) =>
    `Ready: ${what} of ${commit.slice(0, 7)}.`,
  unknownEvent: (eventName: string) =>
    `GitHub sent a ${eventName} event in a shape this version doesn't know. Update @qawolf/cli in the workflow.`,
};
