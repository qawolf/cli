/** The Actions runner reads commands from stderr too, so stdout stays clean for `--json`. */
export function writeWorkflowLine(line: string): void {
  process.stderr.write(`${line}\n`);
}
