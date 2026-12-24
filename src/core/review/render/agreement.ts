import type { Finding } from "~/core/review/result.js";

import { renderFix, renderHeadline, type ReviewAbilities } from "./finding.js";

export function renderAgreement({
  abilities,
  finding,
  id,
}: {
  abilities: ReviewAbilities;
  finding: Finding;
  id: string;
}): string {
  const isFixing =
    finding.fix?.kind === "question" ||
    (finding.fix?.kind === "edits" && abilities.fixesBlocking);
  const next = isFixing
    ? renderFix(finding, abilities)?.text
    : "Push a fix or reply here, and I’ll look again.";
  return `${renderHeadline(finding, id)}\n\nI checked this and agree. ${next ?? ""}`.trim();
}
