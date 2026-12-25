import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import type { SkillRules } from "~/core/review/fix/autoFix.js";
import { maxFixPasses } from "~/core/review/names.js";
import type { Finding, Lane } from "~/core/review/result.js";
import {
  type PreparedFixes,
  prepareFixes,
  type WantedFix,
} from "~/domains/review/fix/prepareFixes.js";

import type { FindingsPlan } from "./planFindings.js";
import type { PostContext } from "./types.js";

/** What the comments may promise about fixes. */
export type FindingFixes = {
  now: ReadonlySet<string>;
  /** Whether a reply can still get one of this level fixed. */
  onRequest: (level: Finding["level"]) => boolean;
};
type Limits = { fixPasses: number; lane: Lane; rules: SkillRules };

/** What can really be fixed, worked out before anything is said about it. */
export async function chooseFixes(
  { fixer, links, log }: PostContext,
  onlyPeopleChange: readonly string[],
  wanted: readonly WantedFix[],
): Promise<PreparedFixes | undefined> {
  if (fixer === undefined || wanted.length === 0) return undefined;
  const prepared = await prepareFixes(
    {
      commit: links.headSha,
      github: fixer,
      onlyPeopleChange,
      repository: links.repository,
    },
    wanted,
  );
  for (const { id, reason } of prepared.leftOut)
    log(reviewPostMessages.fixLeftOut(id, reason));
  return prepared.fixes.length === 0 ? undefined : prepared;
}

/** The open blocking findings that this run's result has the edits for. */
export async function chooseBlockingFixes(
  context: PostContext,
  { known, reported, toPost }: FindingsPlan,
  { fixPasses, lane, rules }: Limits,
): Promise<PreparedFixes | undefined> {
  const open = new Set([
    ...known.flatMap(({ id, level, status }) =>
      level === "blocking" && status === "open" ? [id] : [],
    ),
    ...toPost.flatMap(({ finding, id }) =>
      finding.level === "blocking" ? [id] : [],
    ),
  ]);
  const wanted = [...reported].flatMap(([id, { fix, title }]): WantedFix[] =>
    fix?.kind === "edits" && open.has(id)
      ? [{ edits: fix.edits, id, summary: fix.summary, title }]
      : [],
  );
  if (context.fixer === undefined || wanted.length === 0) return undefined;
  if (rules.autoFix === "off") {
    context.log(reviewPostMessages.autoFixOff);
    return undefined;
  }
  const fixesSlow = rules.autoFix === "all";
  if (lane === "slow" && !fixesSlow) {
    context.log(reviewPostMessages.slowNotFixed);
    return undefined;
  }
  if (fixPasses >= maxFixPasses) {
    context.log(reviewPostMessages.fixPassesUsed(fixPasses));
    return undefined;
  }
  return chooseFixes(
    context,
    fixesSlow ? rules.skillPaths : [...rules.skillPaths, ...rules.alwaysSlow],
    wanted,
  );
}
