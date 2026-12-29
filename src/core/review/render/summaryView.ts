import type { Comments } from "~/core/review/comments.js";
import type { Notice } from "~/core/review/notify.js";
import type { Lane, ReviewResult } from "~/core/review/result.js";

import type { ReviewAbilities } from "./finding.js";
import type { LinkBase } from "./links.js";

export type SummaryFinding = {
  /** Undefined when GitHub took no comment on its line. */
  commentId?: number | undefined;
  file: string;
  line: number;
  needsAnswer: boolean;
  title: string;
  /** Known only in the run that found it. */
  why?: string | undefined;
};

export type SummaryDecision = SummaryFinding & {
  said?: { by: string; commentId: number; text: string } | undefined;
};

export type SummaryReviewer = {
  /** `runs-owner` or `acme/payments`, without the @. */
  handle: string;
  reason: "approved" | "asked-before" | "codeowner" | "named" | "recent";
};

export type SummaryEvidence = NonNullable<ReviewResult["evidence"]>[number];

export type ReviewedView = {
  abilities: ReviewAbilities;
  approval: "fine" | "off" | "refused";
  blocking: SummaryFinding[];
  bugs: "left" | "none-found" | "none-left";
  changedPaths: readonly string[];
  comments: Comments;
  evidence: readonly SummaryEvidence[];
  filesToReview?: number | undefined;
  /** How many blocking findings are being fixed right now. */
  fixing: number;
  /** The same for suggestions, after someone asked for them. */
  fixingSuggestions: number;
  isRestUnseen: boolean;
  lane: Lane;
  laneReason: string;
  lastFix?: { commit: string; findings: SummaryFinding[] } | undefined;
  mergesItself: boolean;
  notices?: readonly Notice[] | undefined;
  reviewer?: SummaryReviewer | undefined;
  /** GitHub took none of the requests, so a person has to ask. */
  reviewerRefused: boolean;
  risk?: string | undefined;
  suggestions: SummaryFinding[];
  suggestionsBeforeReviewer: number;
  toDecide: SummaryDecision[];
  type: "reviewed";
  whereToLook: NonNullable<ReviewResult["whereToLook"]>;
};

export type SummaryView =
  | ReviewedView
  | {
      notices?: readonly Notice[] | undefined;
      problem: string;
      runUrl: string;
      type: "not-reviewed";
    }
  | { notices?: readonly Notice[] | undefined; type: "reviewing" };

export type SummaryLinks = LinkBase;
