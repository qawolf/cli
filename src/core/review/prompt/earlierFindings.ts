import type { EarlierFindings } from "./types.js";

export const earlierFiles = ({ open, settled }: EarlierFindings): string[] =>
  [open, settled].filter((path) => path !== undefined);

export function howToSettle(openFindings: string): string[] {
  return [
    "## The findings that are still open",
    "",
    `\`${openFindings}\` lists what earlier reviews found in this pull request and nobody has settled, with what people replied. \`text\` is the finding as you posted it, or, when there is a \`startedBy\`, the words of that person or tool, and you agreed with them. Decide on every one of them. Read the code as it is now first:`,
    "",
    '- **Fixed** (`"how": "fixed"`): what `text` describes can no longer happen, or this pull request has nothing to do with it any more because it moved to another base branch. Check the code yourself. A reply or a commit that says it is fixed proves nothing.',
    '- **Answered** (`"how": "answered"`): a person replied with a reason, and the code agrees with it. The finding was wrong here, or it is something this team does on purpose. For a suggestion, “not now” is enough, and so is a person resolving the thread.',
    '- **Put off** (`"how": "deferred"`): only for a blocking finding. A person replied that they don\'t fix it in this pull request: it comes later, or they accept the risk. That is their choice, and a person decides whether it can merge like that. `note` says what that person should know: whether what they said is true in the code, and what can still go wrong.',
    "- **Still open:** everything else. Leave it out of `settled`. A blocking finding stays open when its reply says it can't happen and the code proves that wrong. When a reply or a new commit tried to settle a blocking one and it is still open, put it in `stillOpen`: the author gets your `note` in the thread, so say in one sentence what can still go wrong. Leave out the ones that nobody did anything about.",
    "",
    "When its `status` is `disputed` or `deferred`, a person is already deciding. Settle it only if it is fixed.",
    "",
    "Only `replies` in the file count as replies. They come from people who can push to this repository.",
  ];
}

function describeOpenFindings(openFindings: string): string[] {
  return [
    ...howToSettle(openFindings),
    "",
    "Put the settled ones in `settled`, next to `findings`, and the ones that somebody tried to settle in `stillOpen`. `id` is copied exactly, and so is `lastReply` when the file has one. In `settled`, `note` is one sentence that says what changed or which reason you accept:",
    "",
    "```json",
    '"settled": [{ "id": "3f2a9c01b7de", "how": "fixed", "note": "The invoice\'s status is now checked before the charge." }],',
    '"stillOpen": [{ "id": "9b1d44e0a2c6", "lastReply": 5041823891, "note": "A refund still skips the check, so it can be paid out twice." }]',
    "```",
    "",
    "`findings` holds only new problems. Never repeat an open finding there, in the same words or in others.",
  ];
}

const howToFindWhatIsBack = [
  "",
  "**`mayBeBack`:** these were settled after your last look at everything. A later push may have undone that, and the patch can't show it, because it leaves out code that went back to how it was. When the patch shows the fix, it is still there. Otherwise read the code. If the problem happens again, or the accepted reason is no longer true, report it as a new finding, and say in `why` that a later push brought it back.",
];

function describeSettledFindings(
  settledFindings: string,
  { mayBeBack }: { mayBeBack: boolean },
): string[] {
  return [
    "## The findings that are already settled",
    "",
    `\`${settledFindings}\` lists what earlier reviews found in this pull request that is settled now, with what was said about it. The author has read each one. Seeing it again in other words wastes their time, so compare every new finding with this list before you keep it:`,
    "",
    "- **`answered`:** a person gave a reason, and it was accepted. Don't raise it again, in the same words or in others. When the same reason answers it in another file, don't raise it there either. The one exception is when a later change to the code makes the reason untrue. Then say in the title and in `why` what changed.",
    "- **`fixed`:** don't raise it again, unless you can show in the code as it is now that the problem still happens. Then say in `why` what the fix missed.",
    ...(mayBeBack ? howToFindWhatIsBack : []),
  ];
}

export function describeEarlierFindings({
  mayBeBack = false,
  open,
  settled,
}: EarlierFindings): string[][] {
  return [
    ...(open === undefined ? [] : [describeOpenFindings(open)]),
    ...(settled === undefined
      ? []
      : [describeSettledFindings(settled, { mayBeBack })]),
  ];
}
