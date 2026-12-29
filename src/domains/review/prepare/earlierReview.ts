import { join } from "node:path";

import type { EarlierFindings } from "~/core/review/prompt/types.js";
import { holdsTheMerge, isUnsettled } from "~/core/review/secondLook.js";
import type { FindingState, Verdict } from "~/core/review/state.js";

import {
  hasReplyToAnswer,
  withConversation,
  withReplies,
} from "./openFindings.js";
import { listOtherComments } from "./otherComments.js";
import type { Conversation } from "./readConversation.js";
import type { PrepareInput } from "./types.js";

/**
 * A full review gets these too. Without them, the agent would post the same
 * problem again in other words, and an old finding could never be settled.
 */
export async function writeEarlierFindings(
  { folder, fs }: PrepareInput,
  {
    checked,
    conversation: { canPush, comments, threads },
    evidence,
    known,
    settledSince,
  }: {
    checked: readonly string[];
    conversation: Conversation;
    evidence: NonNullable<Verdict["evidence"]>;
    known: readonly FindingState[];
    settledSince: readonly string[];
  },
): Promise<
  EarlierFindings & {
    hasOpenBlocker: boolean;
    hasReplyToAnswer: boolean;
    otherComments: string | undefined;
  }
> {
  const write = async (name: string, content: readonly object[]) => {
    if (content.length === 0) return undefined;
    const path = join(folder, name);
    await fs.writeFile(path, `${JSON.stringify(content, undefined, 2)}\n`);
    return path;
  };
  const open = known.filter(isUnsettled);
  const settled = known.filter((finding) => !isUnsettled(finding));
  const mayBeBack = ({ id }: Pick<FindingState, "id">) =>
    settledSince.includes(id);
  return {
    hasOpenBlocker: open.some(holdsTheMerge),
    hasReplyToAnswer: hasReplyToAnswer({ canPush, findings: open, threads }),
    lastEvidence: await write("last-evidence.json", evidence),
    mayBeBack: settled.some(mayBeBack),
    otherComments: await write(
      "other-comments.json",
      listOtherComments({
        canPush,
        checked,
        comments,
        joined: new Set(known.map(({ commentId }) => commentId)),
        threads,
      }),
    ),
    open: await write(
      "open-findings.json",
      withReplies({ canPush, findings: open, threads }),
    ),
    settled: await write(
      "settled-findings.json",
      withConversation({ canPush, findings: settled, threads }).map((finding) =>
        mayBeBack(finding) ? { ...finding, mayBeBack: true } : finding,
      ),
    ),
  };
}
