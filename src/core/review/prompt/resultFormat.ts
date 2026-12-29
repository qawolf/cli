import { maxRulesInEvidence, reviewSkillPath } from "~/core/review/names.js";
import type { ReviewResult } from "~/core/review/result.js";

const exampleResult: ReviewResult = {
  considered: [
    {
      file: "src/support/refund.ts",
      line: 30,
      preventedBy:
        "`src/support/refund.ts:22` refuses an amount above the invoice's total.",
      problem: "Support can refund more than the customer paid.",
    },
  ],
  evidence: [
    {
      file: reviewSkillPath,
      line: 24,
      needsPerson: true,
      rule: "Charging customers",
      why: "`src/billing/charge.ts` adds a retry to the job that charges the card.",
    },
    {
      needsPerson: false,
      rule: "Sign-in and access",
      why: "`src/support/refund.ts` keeps the same permission check.",
    },
  ],
  findings: [
    {
      file: "src/billing/charge.ts",
      fix: {
        edits: [
          {
            endLine: 43,
            file: "src/billing/charge.ts",
            replacement:
              '  if (invoice.status === "paid") return;\n  await chargeCard(invoice);',
            startLine: 43,
          },
        ],
        kind: "edits",
        summary: "Stop before the charge when the invoice is already paid.",
      },
      level: "blocking",
      line: 43,
      rule: {
        file: "AGENTS.md",
        line: 18,
        text: "Every job must be safe to run twice.",
      },
      seenHere:
        "Every customer with an open invoice. `src/jobs/chargeInvoices.ts:12` runs each night and retries after a timeout.",
      steps:
        "1. A customer's payment goes through, and the job times out before it saves.\n2. The queue runs the job again.\n3. `chargeCard` runs a second time for the same invoice.",
      title: "Customers can be charged twice for one invoice",
      why: "When the job is retried after a timeout, nothing checks whether the invoice was already paid. The card is charged again.",
    },
    {
      file: "src/billing/receipt.ts",
      fix: {
        kind: "question",
        question: "Should a refunded invoice still get a receipt?",
      },
      level: "suggestion",
      line: 12,
      seenHere:
        "Support refunds an invoice from `src/support/refund.ts:30`, and that closes it.",
      title: "Refunded customers still get a receipt",
      why: "The new receipt goes out for every closed invoice, and a refund closes one too.",
    },
  ],
  lane: "slow",
  laneReason: "It changes when customers are charged.",
  risk: "A customer could pay twice for the same invoice.",
  version: 1,
  whereToLook: [
    {
      file: "src/billing/charge.ts",
      line: 43,
      note: "The charge, and what stops a second one.",
    },
  ],
};

/** How to write the edits of a fix. */
export const editRules =
  "`startLine` to `endLine` are replaced, both included, counted in the file as it is now with the change in it. `replacement` is the full new text of those lines, with the right indentation and no line break at the end. An empty one deletes them. At most 20 edits that don't overlap. Never edit a workflow file or a lockfile.";

export function describeResult(resultFile: string): string[] {
  return [
    "## What to write",
    "",
    `Write one JSON object to \`${resultFile}\`. No Markdown fence, no comments, nothing before or after it. This made-up example shows the shape:`,
    "",
    "```json",
    JSON.stringify(exampleResult, undefined, 2),
    "```",
    "",
    "- `findings`: most serious first, at most 50. `[]` when there are none.",
    "- `file`: the path inside the repository, such as `src/billing/charge.ts`. Never the folder you read it from.",
    "- `line`: the line number in the file with the change in it. It must be a line the change adds or edits. For a problem in code nobody touched, use the changed line that causes it. For removed code, use the closest line the diff still shows, or the code that still needs it when the whole file is gone. Add `startLine` when the problem covers several lines, with `line` as the last one.",
    "- `title`: at most 12 words. What a person using or running the product would notice, not what the code does. “Customers can be charged twice for one invoice”, not “Missing idempotency check in chargeInvoice”.",
    "- `why`: one to three short sentences in plain words. When it happens, and what it breaks. Don't repeat the title or describe the fix.",
    "- `steps`: blocking only. A short numbered list from what someone does to what goes wrong.",
    "- `seenHere`: who it happens to, and the file and line that show it comes up here, or that you didn't see it come up. It is not posted.",
    "- `rule`: only when a rule file above says it. Quote it word for word, with its file and line. Otherwise leave it out.",
    "- `fix`: one of two kinds, or left out.",
    `  - \`edits\`: only when you are sure, and the edits are the whole fix. ${editRules} \`summary\` says what it does in one sentence.`,
    "  - `question`: when the right fix depends on what the team wants. Ask one question the author can answer in a sentence.",
    "  - Leave `fix` out when you are not sure of it.",
    "- `considered`: every problem that you noticed and left out. It is not posted. `preventedBy` names the file and line that you opened and that prevents it every time, or the rule above that leaves it out.",
    "- `laneReason`: one short sentence of at most 15 words, such as “Only changes words on the settings page.” Say what the change does. Leave out rule files and line numbers, because `evidence` has them.",
    `- \`evidence\`: the lane rules that you held this change against, at most ${maxRulesInEvidence}. First every rule that makes it slow, then the ones that came closest and don't.`,
    "  - `rule`: what the rule is about, in at most 8 words.",
    "  - `file` and `line`: where the team wrote the rule. Leave them out for the list in this prompt.",
    "  - `needsPerson`: true when the rule makes this change slow. In the fast lane it is false for every rule.",
    "  - `why`: what the change does or doesn't do about it, in at most 25 words. Name the file that shows it. Say only what you read.",
    "- `risk` and `whereToLook`: slow only. `risk` is what could go wrong, in one sentence of at most 20 words. `whereToLook` is at most 3 places for the owner to read first.",
    "- `owners`: slow only, and only when the review skill says where owners are written down. Look there for the changed files and list at most 5, as GitHub logins or `org/team`, with no @. Otherwise leave it out: CODEOWNERS is used.",
    "",
    "Limits, in words a person sees: 80 for a blocking finding, 65 for a suggestion. Count the title, `why`, and the fix's summary or question. Leave out `steps`, `rule` and code.",
    "",
    "Write as you would to a colleague: short, plain and exact. No scores, no emoji, no @names, no links, no HTML.",
  ];
}

export function describeLastCheck(resultFile: string): string[] {
  return [
    "## Before you finish",
    "",
    "Go back over each finding and open the line it names once more. Check that every claim matches the code you read. Merge findings that share the same root cause or fix into one. Move a finding to `considered` when the software still does its job (unless it breaks a rule the team wrote itself under **Check**), when it is an intentional change that loses nothing, when it already happened the same way before this change, when it needs an implausible setup with non-catastrophic harm, or when it is a rare edge case with small harm. Read each reason in `considered` again. Move a problem back to `findings` when it causes serious harm or breaks realistic valid use, and was dropped only because no in-repo test passes that input, because it involves concurrency or a halfway failure, or because you couldn't open outside code.",
    "",
    `Read \`${resultFile}\` back. It is valid JSON, every finding still holds, and every \`file\` and \`line\` is right. A file in another shape is thrown away, and the pull request counts as not reviewed. If you couldn't read the change, write no file and say why.`,
  ];
}
