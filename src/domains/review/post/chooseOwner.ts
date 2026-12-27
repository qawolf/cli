import type { SummaryReviewer } from "~/core/review/render/summaryView.js";
import { isSameHandle } from "~/core/review/sameHandle.js";

import type { RequestedReviewer } from "./readRequested.js";

export type OwnerChoice = {
  settledOn: SummaryReviewer | undefined;
  toAsk: SummaryReviewer[];
};

const maxAsked = 8;

export const includesHandle = (handles: readonly string[], handle: string) =>
  handles.some((one) => isSameHandle(one, handle));

export function chooseOwner({
  engaged,
  owners,
  requested,
}: {
  engaged: readonly string[];
  owners: readonly SummaryReviewer[];
  requested: readonly RequestedReviewer[];
}): OwnerChoice {
  const isEngaged = ({ handle }: SummaryReviewer) =>
    includesHandle(engaged, handle);
  const wasTakenOff = (owner: SummaryReviewer) =>
    !isEngaged(owner) &&
    requested.some(({ handle }) => isSameHandle(handle, owner.handle));
  const isOnlyRecent = ({ reason }: SummaryReviewer) => reason === "recent";

  const candidates = owners.filter(
    (owner) =>
      isEngaged(owner) ||
      (!wasTakenOff(owner) && (engaged.length === 0 || !isOnlyRecent(owner))),
  );
  const askedByUs = candidates.find(
    (owner) =>
      isEngaged(owner) &&
      requested.some(
        ({ handle, isByUs }) => isByUs && isSameHandle(handle, owner.handle),
      ),
  );
  if (askedByUs) return { settledOn: askedByUs, toAsk: [] };

  const engagedAt = candidates.findIndex(isEngaged);
  const [someoneElse] = engaged;
  return {
    settledOn:
      candidates[engagedAt] ??
      (someoneElse === undefined
        ? undefined
        : { handle: someoneElse, reason: "asked-before" }),
    toAsk: candidates
      .slice(0, engagedAt === -1 ? undefined : engagedAt)
      .slice(0, maxAsked),
  };
}
