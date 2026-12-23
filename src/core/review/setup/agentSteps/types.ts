/** YAML for the review job's steps, indented as items of its `steps` list. */
export type AgentSteps = {
  /** Runs before any key is in the environment. */
  install: string;
  /** The only step that gets the agent's key. */
  run: string;
};

export const chosenModel = "${{ steps.prepare.outputs.model }}";
export const chosenReasoning = "${{ steps.prepare.outputs.reasoning }}";
const chosenAgent = "steps.prepare.outputs.agent";
export const whenAgentIs = (agent: "claude" | "codex" | "cursor") =>
  `${chosenAgent} == '${agent}'`;
export const startsOnlyChosenAgent = (workflow: string): boolean =>
  workflow.includes(chosenAgent);
