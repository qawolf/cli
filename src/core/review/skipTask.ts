import type { ReviewTask } from "./task.js";

export const skip = (reason: string): ReviewTask => ({ reason, type: "skip" });
