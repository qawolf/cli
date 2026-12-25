import { z } from "zod";

export const sentence = z.string().trim().min(1).max(600);

export const repositoryPath = z
  .string()
  .min(1)
  .max(1024)
  .refine(
    (path) =>
      !/^\/|^[A-Za-z]:|\\/.test(path) && !path.split("/").includes(".."),
    "must be a path inside the repository",
  );

export const lineNumber = z.number().int().positive();

export const consideredSchema = z
  .array(
    z.object({
      file: repositoryPath,
      line: lineNumber.optional(),
      preventedBy: sentence,
      problem: sentence,
    }),
  )
  .max(100);
