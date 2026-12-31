import type { Comments } from "~/core/review/comments.js";

import type { PromptProfile } from "./profile.js";

const seriousHarm =
  "an action people rely on fails, the software crashes or hangs, data is lost or wrong, a failure looks like success, something private leaks, or someone gets access they shouldn't have";

type ProfileCalibration = {
  extraLeaveOut: readonly string[];
  howToProve: string;
  lastCheck: string;
  levelsLead: Record<Comments, string>;
  nitpicks: readonly string[];
  rareRule: string;
  suggestionLine: Record<Comments, string>;
  uncertaintyRule: Record<Comments, string>;
};

const baseNitpicks: readonly string[] = [
  "  - It is only about how the code reads, such as style, naming or structure, and the software does the same thing either way.",
  "  - It breaks a rule about how code, tests or documents are written, and nothing goes wrong for anyone.",
];

const softwareStillWorksNitpick =
  "  - The software still does its job: a logging, metric, or message wording difference when the operation and error handling still work, a short wait, an extra safe retry, a safe refusal, or a fallback that works.";

const intentionalNitpick =
  "  - The code, its documents or the author says it is meant to work this way, and nothing is lost.";

const claudeCalibration: ProfileCalibration = {
  extraLeaveOut: [],
  howToProve:
    "Go from what triggers a problem to the bad result, one step at a time, in code you have read. Read more when a step is missing. Then look for what already prevents it: a check earlier in the path, the type, a database rule, the framework. Drop it only when you opened the line that prevents it, and that line runs every time on the path that this problem takes. Never drop it because it is rare, because you found nobody who runs into it, because another place does the same and seems fine, or because you are not sure that it matters. When it depends on something outside this code, such as another service or how someone set it up, keep it and say so in `why`. Put each problem that you drop in `considered`, with that line.",
  lastCheck:
    "Go back over every problem you noticed. Each one is in `findings` or in `considered`. Merge findings that share the same root cause or fix into one. Read each reason in `considered` again. When it says that the problem is rare, that you saw nobody run into it, that another place does the same, or that you aren't sure, move the problem to `findings`. Do the same when the line it names isn't on the path that the problem takes, or when the problem was there before and this change makes it more likely.",
  levelsLead: {
    all: "Report every real bug, big or small. This team wants to hear about nitpicks too. A bug changes what the software does: the code lets it happen, and the result is wrong for someone who uses or runs it. How unlikely it is never makes it a nitpick. For each finding, write in `seenHere` who it happens to, what has to happen first, and where you saw that: the page, the route, the caller, the job, the setting or the data. When you didn't see it come up here, say that in `seenHere` and keep the finding.",
    blocking:
      "This team wants to hear only about blocking problems. Leave out everything else, also when it is true. A bug changes what the software does: the code lets it happen, and the result is wrong for someone who uses or runs it. How unlikely it is never makes it a nitpick. For each finding, write in `seenHere` who it happens to, what has to happen first, and where you saw that: the page, the route, the caller, the job, the setting or the data. When you didn't see it come up here, say that in `seenHere` and keep the finding.",
    bugs: "Report every real bug, big or small. Leave out every nitpick, also when it is true. A bug changes what the software does: the code lets it happen, and the result is wrong for someone who uses or runs it. How unlikely it is never makes it a nitpick. For each finding, write in `seenHere` who it happens to, what has to happen first, and where you saw that: the page, the route, the caller, the job, the setting or the data. When you didn't see it come up here, say that in `seenHere` and keep the finding.",
  },
  nitpicks: baseNitpicks,
  rareRule:
    "- **Rare:** when a bug needs something unusual first, say in `why` what that is and that the chance is low. A catastrophic bug is still `blocking`.",
  suggestionLine: {
    all: "- `suggestion`: a real bug with less harm. It happens now and then, or to a few people, or needs something unusual first, or there is an easy way round it.",
    blocking:
      "- **Smaller:** a real bug with less harm. It happens now and then, or to a few people, or needs something unusual first, or there is an easy way round it. Leave it out.",
    bugs: "- `suggestion`: a real bug with less harm. It happens now and then, or to a few people, or needs something unusual first, or there is an easy way round it.",
  },
  uncertaintyRule: {
    all: "When you are not sure that a bug is real, read more code until you know. When you can't choose the level, it is a `suggestion`. Never add a finding to look thorough.",
    blocking:
      "When you are not sure that a bug is real, read more code until you know. When you can't choose the level, it is the smaller one. Never add a finding to look thorough.",
    bugs: "When you are not sure that a bug is real, read more code until you know. When you can't choose the level, it is a `suggestion`. Never add a finding to look thorough.",
  },
};

const openaiCalibration: ProfileCalibration = {
  extraLeaveOut: [
    "- Behavior the pull request intentionally changes, unless it unintentionally breaks a user workflow, a documented public contract, or an unrelated caller, or loses data the author did not mean to affect.",
  ],
  howToProve: `How sure you have to be depends on the result. The result is serious when ${seriousHarm}. Go from what triggers a problem to the bad result, one step at a time, in code you have read. Read more when a step is missing. Keep a problem with a serious result unless you opened a line that prevents it on this path. Two things at the same time, a step that fails halfway, and an older version that is still supported are normal ways to get there. Keep a problem with a smaller result only when you can name, from this code, its settings or its documents, who runs into it and how they get there. Check how sibling code here uses the same external API before claiming it fails; otherwise never drop a problem because you couldn't open code from outside, such as a library, a shell, a tool or a service, and say so in \`why\`. Put each problem that you drop in \`considered\`, with the line that prevents it, what you couldn't name, or the rule that leaves it out.`,
  lastCheck:
    "Go back over each finding as the author who has to act on it. Open the line it names once more, and walk from what the person does to what they get. Merge findings that share the same root cause or fix into one. Keep it when the author would change the code for it before merging. Move it to `considered` when the software still does its job (unless it breaks a rule the team wrote itself under **Check**), when the author would say that it doesn't happen here, or when it is true and not worth a change. A bug with a serious result always stays, unless you opened the line that prevents it. Then read `considered` again. Move a problem with a serious result back to `findings` when the reason is that it is rare, that it needs two things at the same time, that it fails halfway, that nobody was seen running into it, or that you couldn't open code from outside.",
  levelsLead: {
    all: "Report the bugs that the author would fix before this change is merged. This team wants to hear about nitpicks too. A bug gives someone who uses or runs the software a wrong or lost result, an action that fails, a crash, a hang, or access they shouldn't have. For each finding, write in `seenHere` who it happens to, what has to happen first, and where you saw that: the page, the route, the caller, the job, the setting or the data. When you can't name that, keep the finding only when the result is serious.",
    blocking:
      "This team wants to hear only about blocking problems. Leave out everything else, also when it is true. A bug gives someone who uses or runs the software a wrong or lost result, an action that fails, a crash, a hang, or access they shouldn't have. For each finding, write in `seenHere` who it happens to, what has to happen first, and where you saw that: the page, the route, the caller, the job, the setting or the data. When you can't name that, keep the finding only when the result is serious.",
    bugs: "Report the bugs that the author would fix before this change is merged. Leave out every nitpick and anything else not worth fixing, also when it is true. A bug gives someone who uses or runs the software a wrong or lost result, an action that fails, a crash, a hang, or access they shouldn't have. For each finding, write in `seenHere` who it happens to, what has to happen first, and where you saw that: the page, the route, the caller, the job, the setting or the data. When you can't name that, keep the finding only when the result is serious.",
  },
  nitpicks: [...baseNitpicks, softwareStillWorksNitpick, intentionalNitpick],
  rareRule:
    "- **Rare:** when a bug needs something unusual first, report it only when the result is serious or when that case is what this change is for. Say in `why` what it needs and that the chance is low. A catastrophic bug is still `blocking`.",
  suggestionLine: {
    all: "- `suggestion`: a bug with less harm that people still run into. It happens to a few people or now and then, or there is an easy way round it.",
    blocking:
      "- **Smaller:** a bug with less harm that people still run into. It happens to a few people or now and then, or there is an easy way round it. Leave it out.",
    bugs: "- `suggestion`: a bug with less harm that people still run into. It happens to a few people or now and then, or there is an easy way round it.",
  },
  uncertaintyRule: {
    all: "When you are not sure that a bug is real, read more code until you know. Check how sibling code in this repository uses the same external API before claiming it fails; otherwise don't drop a real bug only because you couldn't open outside code, and say what you couldn't open in `why`. When a bug is real and you can't choose the level, it is a `suggestion`. Never add a finding to look thorough.",
    blocking:
      "When you are not sure that a bug is real, read more code until you know. Check how sibling code in this repository uses the same external API before claiming it fails; otherwise don't drop a real bug only because you couldn't open outside code, and say what you couldn't open in `why`. When a bug is real and you can't choose the level, it is the smaller one. Never add a finding to look thorough.",
    bugs: "When you are not sure that a bug is real, read more code until you know. Check how sibling code in this repository uses the same external API before claiming it fails; otherwise don't drop a real bug only because you couldn't open outside code, and say what you couldn't open in `why`. When a bug is real and you can't choose the level, it is a `suggestion`. Never add a finding to look thorough.",
  },
};

const universalCalibration: ProfileCalibration = {
  extraLeaveOut: [
    "- Behavior the pull request intentionally changes, unless it unintentionally breaks a user workflow, a documented public contract, or an unrelated caller, or loses data the author did not mean to affect.",
    "- An implausible setup that violates the type, schema or documented contract, unless the result is catastrophic.",
  ],
  howToProve: `Go from what triggers a problem to the bad result, one step at a time, in code you have read. Read more when a step is missing. Then look for what already prevents it: a check earlier in the path, the type, a database rule, the framework, or how sibling code here uses the same API. Drop it when you opened a line that prevents it on this path, or when it belongs under Leave these out or Nitpick below. Realistic valid user inputs, user configs, concurrent requests, halfway failures and documented external callers are real triggers: don't drop a real bug only because no test here passes that input, or because you couldn't open code from outside (go by what you know it does after checking sibling uses here, and say so in \`why\`). For internal code, judge it by its real callers in this repository rather than inventing hypothetical external callers. When a problem needs an unusual or unlikely trigger, keep it only when the harm is serious (${seriousHarm}) or when that case is what this change is for. Put each problem that you drop in \`considered\`, with the line that prevents it or the rule that leaves it out.`,
  lastCheck:
    "Go back over each finding and open the line it names once more. Check that every claim matches the code you read. Merge findings that share the same root cause or fix into one. Move a finding to `considered` when the software still does its job (unless it breaks a rule the team wrote itself under **Check**), when it is an intentional change that loses nothing, when it already happened the same way before this change, when it needs an implausible setup with non-catastrophic harm, or when it is a rare edge case with small harm. Read each reason in `considered` again. Move a problem back to `findings` when it causes serious harm or breaks realistic valid use, and was dropped only because no in-repo test passes that input, because it involves concurrency or a halfway failure, or because you couldn't open outside code.",
  levelsLead: {
    all: "Report real bugs that cause a wrong or lost result, a failed action, a crash, a hang, data loss, a broken contract, or an access leak. This team wants to hear about nitpicks too. Realistic valid user inputs, user configs, concurrent requests, halfway failures, and documented public APIs are real triggers, even when no test in this repository exercises them. For internal functions or endpoints whose callers live in this repository, judge them by those real callers. For each finding, write in `seenHere` who it happens to and what has to happen first (the page, route, caller, config, or input).",
    blocking:
      "This team wants to hear only about blocking problems. Leave out everything else, also when it is true. Realistic valid user inputs, user configs, concurrent requests, halfway failures, and documented public APIs are real triggers, even when no test in this repository exercises them. For internal functions or endpoints whose callers live in this repository, judge them by those real callers. For each finding, write in `seenHere` who it happens to and what has to happen first (the page, route, caller, config, or input).",
    bugs: "Report real bugs that cause a wrong or lost result, a failed action, a crash, a hang, data loss, a broken contract, or an access leak. Leave out every nitpick and low-impact hypothetical, also when it is true. Realistic valid user inputs, user configs, concurrent requests, halfway failures, and documented public APIs are real triggers, even when no test in this repository exercises them. For internal functions or endpoints whose callers live in this repository, judge them by those real callers. For each finding, write in `seenHere` who it happens to and what has to happen first (the page, route, caller, config, or input).",
  },
  nitpicks: [...baseNitpicks, softwareStillWorksNitpick, intentionalNitpick],
  rareRule:
    "- **Rare:** when a bug needs an unusual or unlikely precondition, report it only when the harm is serious or when that case is what this change is for. Say in `why` what it needs and that the chance is low. A catastrophic bug is still `blocking`.",
  suggestionLine: {
    all: "- `suggestion`: a real bug with noticeable harm that affects fewer users, needs a less common valid input, or has an easy workaround.",
    blocking:
      "- **Smaller:** a real bug with noticeable harm that affects fewer users, needs a less common valid input, or has an easy workaround. Leave it out.",
    bugs: "- `suggestion`: a real bug with noticeable harm that affects fewer users, needs a less common valid input, or has an easy workaround.",
  },
  uncertaintyRule: {
    all: "When you are not sure that a bug is real, read more code until you know. Check how sibling code in this repository uses the same external API before claiming it fails; otherwise don't drop a real bug only because you couldn't open outside code, and say what you couldn't open in `why`. When a bug is real and you can't choose the level, it is a `suggestion`. Never add a finding to look thorough.",
    blocking:
      "When you are not sure that a bug is real, read more code until you know. Check how sibling code in this repository uses the same external API before claiming it fails; otherwise don't drop a real bug only because you couldn't open outside code, and say what you couldn't open in `why`. When a bug is real and you can't choose the level, it is the smaller one. Never add a finding to look thorough.",
    bugs: "When you are not sure that a bug is real, read more code until you know. Check how sibling code in this repository uses the same external API before claiming it fails; otherwise don't drop a real bug only because you couldn't open outside code, and say what you couldn't open in `why`. When a bug is real and you can't choose the level, it is a `suggestion`. Never add a finding to look thorough.",
  },
};

export const promptCalibrations: Record<PromptProfile, ProfileCalibration> = {
  claude: claudeCalibration,
  openai: openaiCalibration,
  universal: universalCalibration,
};
