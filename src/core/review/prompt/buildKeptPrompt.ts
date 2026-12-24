export function buildKeptPrompt(resultFile: string, why: string): string {
  return `# Nothing to review

${why} The result is already in \`${resultFile}\`. Leave that file as it is, and stop here.
`;
}
