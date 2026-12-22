import { makePullRequest } from "./pullRequest.testUtils.js";

export function makeFixable() {
  const code: Record<string, string> = { "src/db.ts": "a\nb\n" };
  return { ...makePullRequest(), code };
}

export const idIn = (body = "") =>
  /finding ([0-9a-f]{12})/.exec(body)?.[1] ?? "";

export function skillWith(...settings: string[]) {
  const lines = settings.map((one) => `  ${one}\n`).join("");
  return `---\nname: code-review\nmetadata:\n${lines}---\n`;
}
