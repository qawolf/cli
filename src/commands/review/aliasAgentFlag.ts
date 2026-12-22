/**
 * Lets `review init --agent codex` work. The program's own `--agent` switch
 * takes that flag wherever it is written, so `init` declares
 * `--coding-agent` and the short form is rewritten before Commander reads it.
 * A bare `--agent` still means output for an agent.
 */
export function aliasAgentFlag(argv: readonly string[]): string[] {
  const start = argv.findIndex(
    (word, index) => word === "review" && argv[index + 1] === "init",
  );
  if (start === -1) return [...argv];
  const read: string[] = [];
  for (const [index, word] of argv.entries()) {
    if (index > start && read.at(-1) === "--agent" && !word.startsWith("-"))
      read[read.length - 1] = `--coding-agent=${word}`;
    else if (index > start && word.startsWith("--agent="))
      read.push(word.replace("--agent", "--coding-agent"));
    else read.push(word);
  }
  return read;
}
