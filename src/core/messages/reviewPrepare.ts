export const reviewPrepareMessages = {
  badEvent: (path: string) =>
    `Couldn't read GitHub's event at ${path}. It is not JSON.`,
  baseNotFound: (base: string) =>
    `Couldn't find a commit both this branch and ${JSON.stringify(base)} come from. Check the name, and fetch it first if it is only on the remote.`,
  gitFailed: (what: string, detail: string) =>
    `Couldn't ${what}: ${detail === "" ? "git gave no reason." : detail}`,
  githubFailed: (what: string, status: number, message: string) =>
    [
      `Couldn't ${what} from GitHub${status === 0 ? "" : ` (HTTP ${String(status)})`}: ${message.replace(/\s+/g, " ")}`,
      ...(status === 401 || status === 403 || status === 404
        ? [
            "Check that the job has `contents: read` and `pull-requests: read`, and that GH_TOKEN is the workflow's token.",
          ]
        : []),
    ].join("\n"),
  headMoved: (commit: string) =>
    `Commit ${commit} is no longer on the pull request, so someone pushed over it while this was starting. The run for the new commit reviews it.`,
  missingEnv: (names: readonly string[]) =>
    `Missing ${names.join(", ")}. This command runs inside GitHub Actions, in the workflow that QA Wolf's setup adds.`,
  nothingToDo: (reason: string) => `Nothing for the agent to do. ${reason}`,
  ready: (what: string, commit: string) =>
    `Ready: ${what} of ${commit.slice(0, 7)}.`,
  unknownEvent: (eventName: string) =>
    `GitHub sent a ${eventName} event in a shape this version doesn't know. Update @qawolf/cli in the workflow.`,
};
