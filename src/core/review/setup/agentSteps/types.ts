/** YAML for the review job's steps, indented as items of its `steps` list. */
export type AgentSteps = {
  /** Runs before any key is in the environment. */
  install: string;
  /** The only step that gets the agent's key. */
  run: string;
};
