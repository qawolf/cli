import { isNewerVersion } from "~/core/version.js";

import type { ReviewAgent } from "./agents.js";
import {
  renderReviewWorkflow,
  type WorkflowChoices,
} from "./renderReviewWorkflow.js";
import { readWorkflowMark } from "./workflowMarker.js";

/**
 * `edited` is a workflow `init` wrote and a person changed. `foreign` is one
 * `init` never wrote. Neither is touched.
 */
export type WorkflowPlan =
  | { type: "create" | "update"; content: string }
  | { type: "same" | "edited" | "foreign" };

export function planWorkflow({
  choices,
  existing,
}: {
  choices: WorkflowChoices;
  /** The file as it is now, if it is there. */
  existing: string | undefined;
}): WorkflowPlan {
  if (existing === undefined)
    return { content: renderReviewWorkflow(choices), type: "create" };
  const mark = readWorkflowMark(existing);
  if (!mark) return { type: "foreign" };
  if (mark.isEdited) return { type: "edited" };
  const content = renderReviewWorkflow(choices);
  return content === existing.replaceAll("\r\n", "\n")
    ? { type: "same" }
    : { content, type: "update" };
}

/** Keeps what an earlier run chose unless the person asks for something else. */
export function chooseVersions({
  askedEnvironment,
  askedModel,
  agent,
  cliVersion,
  defaultModel,
  existing,
}: {
  askedEnvironment?: string | undefined;
  askedModel: string | undefined;
  agent: ReviewAgent;
  cliVersion: string;
  defaultModel: string;
  existing: string | undefined;
}): Pick<WorkflowChoices, "approve" | "cliVersion" | "environment" | "model"> {
  const mark = existing === undefined ? undefined : readWorkflowMark(existing);
  const keptModel = mark?.agent === agent ? mark.model : undefined;
  return {
    approve: mark?.approve ?? true,
    // An old CLI run again must not move the workflow back.
    cliVersion:
      mark && isNewerVersion(cliVersion, mark.cliVersion)
        ? mark.cliVersion
        : cliVersion,
    environment: askedEnvironment ?? mark?.environment,
    model: askedModel ?? keptModel ?? defaultModel,
  };
}
