/** One file a pull request changes, in the words GitHub uses. */
export type ChangedFile = {
  additions: number;
  deletions: number;
  /** Missing for a binary file, a pure rename, and a change GitHub finds too big to show. */
  patch?: string;
  path: string;
  /** Only for a rename. */
  previousPath?: string;
  status: string;
};

export const namesOf = ({ path, previousPath }: ChangedFile): string[] =>
  previousPath === undefined ? [path] : [path, previousPath];
