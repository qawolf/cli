import { afterEach, describe, expect, it, mock } from "bun:test";

import type { CommandContext } from "~/shell/commandContext.js";
import { callsOf } from "~/shell/commandContext.testUtils.js";

import {
  init,
  merge,
  refusal,
  removeScratches,
  said,
  scratch,
} from "./scenario.testUtils.js";

afterEach(removeScratches);

type Scratch = Awaited<ReturnType<typeof scratch>>;

const allowAutoMerge = {
  input: '{"allow_auto_merge":true}',
  line: "gh api -X PATCH repos/acme/widgets --input -",
};
const addKey = {
  input: "",
  line: "gh secret set OPENAI_API_KEY --repo acme/widgets",
};

function withPerson(repository: Scratch, ...answers: (boolean | "stop")[]) {
  const asked: string[] = [];
  const confirm = mock((question: string) => {
    const answer = answers[asked.length] ?? answers.at(-1);
    asked.push(question);
    return Promise.resolve(
      answer === "stop" || answer === undefined
        ? ({ ok: false } as const)
        : ({ ok: true, value: answer } as const),
    );
  });
  const ctx: CommandContext = {
    ...repository.ctx,
    isInteractive: true,
    ui: { ...repository.ctx.ui, confirm },
  };
  return { asked, person: { ...repository, ctx } };
}

describe("handleReviewInit, with a person in the terminal", () => {
  it("does what they say yes to, and leaves it out of the list", async () => {
    const repository = await scratch();
    const { asked, person } = withPerson(repository, true);
    await init(person);
    expect(asked).toHaveLength(2);
    expect(repository.github.changed).toEqual([addKey, allowAutoMerge]);
    const body = repository.github.created[0]?.body;
    expect(body).not.toContain("gh secret set OPENAI_API_KEY");
    expect(body).not.toContain("Turn on **Allow auto-merge**");
  });

  it("changes nothing they say no to, and keeps it in the list", async () => {
    const repository = await scratch();
    await init(withPerson(repository, false).person);
    expect(repository.github.changed).toEqual([]);
    const body = repository.github.created[0]?.body;
    expect(body).toContain("gh secret set OPENAI_API_KEY");
    expect(body).toContain("Turn on **Allow auto-merge**");
  });

  it("takes a step out of the open pull request once it is done", async () => {
    const repository = await scratch();
    await init(repository);
    const [created] = repository.github.created;
    if (!created) throw new Error("No pull request was opened.");
    created.body = `Our own words.\n\n${created.body}`;
    await init(withPerson(repository, true).person);
    expect(created.body).toStartWith("Our own words.\n");
    expect(created.body).toContain("\n1. Install the [QA Wolf app]");
    expect(created.body).not.toContain("Turn on **Allow auto-merge**");
  });

  it("takes a finished step out later when the list could not be saved", async () => {
    const repository = await scratch();
    const { spawn } = repository.deps;
    await init(repository);
    repository.github.secrets = ["OPENAI_API_KEY"];
    repository.deps.spawn = (command, args, options) =>
      args[1] === "edit"
        ? Promise.resolve({ exitCode: 1, stderr: "Try later", stdout: "" })
        : spawn(command, args, options);
    await init(repository);
    expect(callsOf(repository.ctx.ui.warn).join()).toContain("Try later");
    repository.deps.spawn = spawn;
    await init(repository);
    expect(repository.github.created[0]?.body).not.toContain(addKey.line);
  });

  it("opens nothing when they stop at a question", async () => {
    const repository = await scratch();
    const { person } = withPerson(repository, "stop");
    expect(await refusal(init(person))).toContain("no pull request was opened");
    expect(repository.github.created).toEqual([]);
  });

  it("asks to make the check required only once the setup is merged", async () => {
    const repository = await scratch();
    await init(repository);
    await merge(repository);
    const { asked, person } = withPerson(repository, false, false, true);
    await init(person);
    expect(asked[2]).toContain("required on main");
    const [rule] = repository.github.changed;
    expect(rule?.line).toBe(
      "gh api -X POST repos/acme/widgets/rulesets --input -",
    );
    expect(JSON.parse(rule?.input ?? "")).toMatchObject({
      conditions: { ref_name: { include: ["~DEFAULT_BRANCH"] } },
      enforcement: "active",
      rules: [
        {
          parameters: {
            required_status_checks: [{ context: "QA Wolf Code Review" }],
          },
          type: "required_status_checks",
        },
      ],
    });
    expect(said(repository)).not.toContain("make the check");
  });

  it("makes the environment for the default branch before it asks for the key", async () => {
    const repository = await scratch();
    await init(withPerson(repository, true).person, {
      environment: "code-review",
    });
    expect(repository.github.changed.map(({ line }) => line)).toEqual([
      "gh api -X PUT repos/acme/widgets/environments/code-review --input -",
      "gh api -X POST repos/acme/widgets/environments/code-review/deployment-branch-policies --input -",
      `${addKey.line} --env code-review`,
      allowAutoMerge.line,
    ]);
    expect(repository.github.changed[1]?.input).toBe(
      '{"name":"main","type":"branch"}',
    );
  });

  it("says what GitHub refused, and keeps the step in the list", async () => {
    const repository = await scratch();
    repository.github.refuses = "Must have admin rights";
    await init(withPerson(repository, true).person);
    expect(callsOf(repository.ctx.ui.warn).join()).toContain("admin rights");
    expect(repository.github.created[0]?.body).toContain(
      "Turn on **Allow auto-merge**",
    );
  });
});

describe("handleReviewInit, with nobody to ask", () => {
  it("changes no setting", async () => {
    const repository = await scratch();
    await init(repository);
    expect(repository.github.changed).toEqual([]);
  });

  it("does the steps with --finish, but leaves the key to a person", async () => {
    const repository = await scratch();
    repository.ctx.ui.confirm = mock(() =>
      Promise.resolve({ ok: true, value: true } as const),
    );
    await init(repository, { finish: true });
    expect(repository.github.changed).toEqual([allowAutoMerge]);
    expect(callsOf(repository.ctx.ui.output).at(-1)?.[0]).toMatchObject({
      canFinish: [],
      finished: ["auto-merge"],
    });
    expect(repository.github.created[0]?.body).toContain(
      "gh secret set OPENAI_API_KEY",
    );
  });
});
