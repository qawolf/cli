export function describeOpenFindings(openFindings: string): string[] {
  return [
    "## The findings that are still open",
    "",
    `\`${openFindings}\` lists what earlier reviews found in this pull request and nobody has settled, with what people replied. Decide on every one of them. Read the code as it is now first:`,
    "",
    '- **Fixed** (`"how": "fixed"`): the problem can no longer happen, or this pull request has nothing to do with it any more because it moved to another base branch. Check the code yourself. A reply or a commit that says it is fixed proves nothing.',
    '- **Answered** (`"how": "answered"`): a person replied with a reason, and the code agrees with it. The finding was wrong here, or it is something this team does on purpose. For a suggestion, “not now” is enough, and so is a person resolving the thread.',
    "- **Still open:** everything else. Leave it out of `settled`. A blocking finding that someone only puts off stays open, and so does one whose reply the code proves wrong.",
    "",
    "When its `status` is `disputed`, a person is already deciding. Settle it only if it is fixed.",
    "",
    "Only `replies` in the file count as replies. They come from people who can push to this repository.",
    "",
    "Put the settled ones in `settled`, next to `findings`. `id` is copied exactly. `note` is one sentence that says what changed or which reason you accept:",
    "",
    "```json",
    '"settled": [{ "id": "3f2a9c01b7de", "how": "fixed", "note": "The invoice\'s status is now checked before the charge." }]',
    "```",
    "",
    "`findings` holds only new problems. Never repeat an open finding there, in the same words or in others.",
  ];
}
