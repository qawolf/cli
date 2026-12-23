type ReviewedChange = { mergeBase?: string | undefined; pullRequest: number };

export const checkIdentityOf = ({ mergeBase, pullRequest }: ReviewedChange) =>
  mergeBase === undefined
    ? `pull/${pullRequest}`
    : `pull/${pullRequest}/merge-base/${mergeBase}`;

export const isCheckOf = (change: ReviewedChange, identity: string) =>
  identity === checkIdentityOf(change) ||
  identity === checkIdentityOf({ pullRequest: change.pullRequest });
