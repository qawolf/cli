import { randomUUID } from "node:crypto";

import type { Fs } from "~/shell/fs.js";

/**
 * Adds values to the file GitHub reads a step's outputs or environment from.
 * The delimiter is new each time, so no value can close its own block and add
 * another one. Even so, never pass text from a pull request here.
 */
export async function writeRunnerValues({
  fs,
  path,
  values,
}: {
  fs: Fs;
  path: string;
  values: Record<string, string>;
}): Promise<void> {
  const existing = (await fs.pathExists(path)) ? await fs.readFile(path) : "";
  const blocks = Object.entries(values).map(([name, value]) => {
    const delimiter = `qawolf-${randomUUID()}`;
    return `${name}<<${delimiter}\n${value}\n${delimiter}\n`;
  });
  const separator = existing === "" || existing.endsWith("\n") ? "" : "\n";
  await fs.writeFile(path, `${existing}${separator}${blocks.join("")}`);
}
