export function buildKeptPrompt(resultFile: string): string {
  return `# Nothing to review

The new commits change nothing in this pull request, so its last result still counts. It is already in \`${resultFile}\`. Leave that file as it is, and stop here.
`;
}
