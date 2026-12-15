import { pluralize } from "~/core/pluralize.js";

// Most platform reasons already end with a period.
const withoutPeriod = (reason: string) => reason.replace(/\.$/, "");

const files = (count: number) => pluralize(count, "file");

export const fileMessages = {
  duplicateTarget: (filePath: string, first: string, second: string) =>
    `${first} and ${second} would both upload to ${filePath}. Upload them in separate commands with different --folder values.`,
  invalidTarget: (localPath: string, filePath: string, reason: string) =>
    `${localPath} cannot be uploaded to ${filePath}: ${reason}`,
  missing: (path: string) => `${path} is not a file or folder.`,
  noFiles: (path: string) => `${path} has no files to upload.`,
  unreadable: (path: string) => `${path} is not a readable file.`,
  uploadFailed: (args: {
    localPath: string;
    reason: string;
    total: number;
    uploaded: number;
  }) =>
    args.uploaded === 0
      ? `${args.localPath} failed to upload: ${withoutPeriod(args.reason)}.`
      : `Uploaded ${args.uploaded} of ${files(args.total)}, then ${args.localPath} failed: ${withoutPeriod(args.reason)}. Run the same command again: it replaces the files already uploaded.`,
  uploaded: (count: number, firstPath: string) =>
    count === 1
      ? `Uploaded ${firstPath} to team storage.`
      : `Uploaded ${files(count)} to team storage.`,
  uploadedFile: (filePath: string, sizeBytes: number) =>
    `Uploaded ${filePath} (${sizeBytes} bytes)`,
};
