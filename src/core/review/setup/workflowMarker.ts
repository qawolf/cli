import { createHash } from "node:crypto";

import { isModelName, isReviewAgent, type ReviewAgent } from "./agents.js";

type Marked = {
  agent: ReviewAgent;
  model: string;
  cliVersion: string;
  approve: boolean;
};

export type WorkflowMark = Marked & {
  /** True when a person changed the file after it was generated. */
  isEdited: boolean;
};

const hashOf = (body: string) =>
  createHash("sha256").update(body).digest("hex").slice(0, 16);

export function markWorkflow(
  body: string,
  { agent, approve, cliVersion, model }: Marked,
): string {
  return `# qawolf-review-init agent=${agent} model=${model} cli=${cliVersion} approve=${String(approve)} sha256=${hashOf(body)}
# \`qawolf review init\` updates this file only while you haven't edited it.
${body}`;
}

/** Undefined for a file that `init` did not write. */
export function readWorkflowMark(file: string): WorkflowMark | undefined {
  // A checkout on Windows can turn every line ending into CRLF.
  const text = file.replaceAll("\r\n", "\n");
  const match =
    /^# qawolf-review-init agent=(\S+) model=(\S+) cli=(\S+) approve=(true|false) sha256=([0-9a-f]{16})\n#[^\n]*\n/.exec(
      text,
    );
  if (!match) return undefined;
  const [marker, agent = "", model = "", cliVersion = "", approve, hash] =
    match;
  if (!isReviewAgent(agent) || !isModelName(model)) return undefined;
  return {
    agent,
    approve: approve === "true",
    cliVersion,
    isEdited: hashOf(text.slice(marker.length)) !== hash,
    model,
  };
}
