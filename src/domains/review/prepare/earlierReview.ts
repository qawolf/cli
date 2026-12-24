import { join } from "node:path";

import type { EarlierFindings } from "~/core/review/prompt/types.js";
import { holdsTheMerge, isUnsettled } from "~/core/review/secondLook.js";
import type { FindingState } from "~/core/review/state.js";
import { readWhoCanPush } from "~/domains/review/pullRequest/readPeople.js";
import { readReviewThreads } from "~/domains/review/pullRequest/readReviewThreads.js";

import { dataOf } from "./failure.js";
import {
  hasReplyToAnswer,
  peopleIn,
  withConversation,
  withReplies,
} from "./openFindings.js";
import type { PrepareInput } from "./types.js";

/**
 * A full review gets these too. Without them, the agent would post the same
 * problem again in other words, and an old finding could never be settled.
 */
export async function writeEarlierFindings(
  { folder, fs, ref }: PrepareInput,
  {
    known,
    settledSince,
  }: { known: readonly FindingState[]; settledSince: readonly string[] },
): Promise<
  EarlierFindings & { hasOpenBlocker: boolean; hasReplyToAnswer: boolean }
> {
  if (known.length === 0)
    return {
      hasOpenBlocker: false,
      hasReplyToAnswer: false,
      open: undefined,
      settled: undefined,
    };
  const threads = dataOf(await readReviewThreads(ref), "read the threads");
  const canPush = dataOf(
    await readWhoCanPush({ ...ref, logins: peopleIn(threads) }),
    "read who can push",
  );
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
    mayBeBack: settled.some(mayBeBack),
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
