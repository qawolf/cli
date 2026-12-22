/** GitHub's own words can hold anything, and `::` starts a command to the runner. */
export const toLogLine = (text: string) =>
  text.replace(/\s+/g, " ").replace(/::/g, ": :").replace(/##\[/g, "# #[");
