type ReviewedChange = { mergeBase?: string | undefined; pullRequest: number };

export const checkIdentityOf = ({ mergeBase, pullRequest }: ReviewedChange) =>
  mergeBase === undefined
    ? `pull/${pullRequest}`
    : `pull/${pullRequest}/merge-base/${mergeBase}`;

export function isCheckOf(pullRequest: number, identity: string): boolean {
  const own = checkIdentityOf({ pullRequest });
  return identity === own || identity.startsWith(`${own}/`);
}
