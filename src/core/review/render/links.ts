import { createHash } from "node:crypto";

import { reviewSkillPath } from "~/core/review/names.js";

export type LinkBase = {
  headSha: string;
  pullRequest: number;
  /** `owner/name` */
  repository: string;
  /** `https://github.com`, or the team's own GitHub. */
  serverUrl: string;
  skillFile?: string | undefined;
};

const encodePath = (path: string) =>
  path
    .split("/")
    .map((part) =>
      encodeURIComponent(part).replace(
        /[!'()*]/g,
        (character) => `%${character.charCodeAt(0).toString(16)}`,
      ),
    )
    .join("/");

const pullRequestUrl = ({ pullRequest, repository, serverUrl }: LinkBase) =>
  `${serverUrl}/${repository}/pull/${pullRequest}`;

/** `HEAD` is the default branch, where the review reads its rules. */
export function fileUrl(
  base: LinkBase,
  { file, line, ref }: { file: string; line?: number | undefined; ref: string },
): string {
  const anchor = line === undefined ? "" : `#L${line}`;
  const isSkill = ref === "HEAD" && file === reviewSkillPath;
  const path = isSkill ? (base.skillFile ?? file) : file;
  return `${base.serverUrl}/${base.repository}/blob/${ref}/${encodePath(path)}${anchor}`;
}

export function changedLineUrl(
  base: LinkBase,
  { file, line }: { file: string; line: number },
): string {
  const anchor = createHash("sha256").update(file).digest("hex");
  return `${pullRequestUrl(base)}/files#diff-${anchor}R${line}`;
}

export function commentUrl(base: LinkBase, commentId: number): string {
  return `${pullRequestUrl(base)}#discussion_r${commentId}`;
}

export function shortCommit(sha: string): string {
  return sha.slice(0, 7);
}
