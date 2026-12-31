import type { Comments } from "~/core/review/comments.js";

import { promptCalibrations } from "./calibration.js";
import type { PromptProfile } from "./profile.js";

const ownRule =
  "A line that the team wrote itself under **Check** in its review skill counts, also when it is about style: a change that breaks it gets a `suggestion`. A line there that only points to another file doesn't make every rule in that file count.";

export function describeLevels({
  comments,
  profile = "universal",
}: {
  comments: Comments;
  profile?: PromptProfile | undefined;
}): string[] {
  const calibration = promptCalibrations[profile];
  return [
    "## Bug or nitpick",
    "",
    calibration.levelsLead[comments],
    "",
    "- `blocking`: a bug that people run into in normal use, and that breaks something they rely on or gives them a wrong result. Or a catastrophic one, however rare: the whole service goes down, data is lost for good, money moves wrongly, something private leaks, or someone gets access they shouldn't have.",
    calibration.suggestionLine[comments],
    calibration.rareRule,
    `- **Nitpick:** ${comments === "all" ? "a `suggestion`, never `blocking`." : "leave it out."}`,
    ...calibration.nitpicks,
    "",
    ...(comments === "bugs" ? [ownRule, ""] : []),
    calibration.uncertaintyRule[comments],
  ];
}
