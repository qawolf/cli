import type { Notice } from "~/core/review/notify.js";
import { isSameHandle } from "~/core/review/sameHandle.js";

import { neutraliseLine } from "./neutralise.js";

export function renderNotices(
  notices: readonly Notice[] = [],
  reviewer?: string,
): string | undefined {
  const told = notices.filter(
    ({ handle }) => reviewer === undefined || !isSameHandle(handle, reviewer),
  );
  if (told.length === 0) return undefined;
  const people = told.map(
    ({ about, handle }) =>
      `@${handle} (${about.map((one) => neutraliseLine(one)).join("; ")})`,
  );
  return `**For your information:** ${people.join(", ")}. You don’t have to approve this.`;
}
