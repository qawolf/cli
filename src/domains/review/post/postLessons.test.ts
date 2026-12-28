import { expect, it } from "bun:test";

import { makeLearnRepository } from "~/domains/review/learn/learnRepository.testUtils.js";

import { postLessons } from "./postLessons.js";

it.each([
  [
    "refused:OPENAI_API_KEY",
    [
      "The agent’s key was refused. Put a new one in the secret `OPENAI_API_KEY`.",
    ],
  ],
  ["", []],
])(
  "reports a problem with the agent's key when it left no lessons: %j",
  async (keyProblem, expected) => {
    const { client } = makeLearnRepository();
    const problems: string[] = [];
    await postLessons({
      clients: { posting: client, workflow: client },
      fs: {
        pathExists: () => Promise.resolve(false),
        readFile: () => Promise.reject(new Error("There is no file.")),
      },
      keyProblem,
      pullRequest: 9,
      reportProblem: (problem) => problems.push(problem),
      repository: "acme/shop",
      resultFile: "/result.json",
    });
    expect(problems).toEqual(expected);
  },
);
