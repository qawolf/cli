import { describe, expect, it } from "bun:test";

import { createProgram } from "~/commands/program.js";
import { createSignalRegistry } from "~/shell/signals/createSignalRegistry.js";

import { aliasAgentFlag } from "./aliasAgentFlag.js";

/** What `review init` is given for a command line. */
function initOptions(line: string) {
  const program = createProgram({
    signals: createSignalRegistry(),
  });
  const init = program.commands
    .find((command) => command.name() === "review")
    ?.commands.find((command) => command.name() === "init");
  let seen: Record<string, unknown> = {};
  init?.action((options: Record<string, unknown>) => {
    seen = { ...options, forAgents: program.opts()["agent"] === true };
  });
  program.parse(aliasAgentFlag(["node", "qawolf", ...line.split(" ")]));
  return seen;
}

describe("review init --agent", () => {
  it("picks the agent, written either way", () => {
    for (const line of [
      "review init --agent claude",
      "review init --agent=claude",
      "review init --coding-agent claude",
      "--verbose review init --no-pr --agent claude",
    ])
      expect(initOptions(line)).toMatchObject({ codingAgent: "claude" });
  });

  it("keeps a bare --agent as output for agents", () => {
    for (const line of ["review init --agent", "review init --agent --no-pr"]) {
      const options = initOptions(line);
      expect(options).toMatchObject({ forAgents: true });
      expect(options["codingAgent"]).toBeUndefined();
    }
  });

  it("hands a name it doesn't know to init, which can say which ones it does", () => {
    expect(initOptions("review init --agent gemini")).toMatchObject({
      codingAgent: "gemini",
    });
  });

  it("leaves every other command line alone", () => {
    const argv = ["node", "qawolf", "flows", "list", "--agent", "review"];
    expect(aliasAgentFlag(argv)).toEqual(argv);
  });
});
