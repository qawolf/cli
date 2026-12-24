import { describe, expect, it } from "bun:test";

import { makeCtx } from "~/shell/commandContext.testUtils.js";

import { connectDeps } from "./connectDeps.testUtils.js";
import { makeFixable } from "./fixable.testUtils.js";
import { handleTakeBack } from "./handleTakeBack.js";
import { limitOnce } from "./limitRequests.testUtils.js";
import {
  type FakePullRequest,
  headSha,
  makePullRequest,
  root,
} from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved } from "./results.testUtils.js";
import { checksOf, runPost } from "./runPost.testUtils.js";

const nextCommit = "77b1f3a".padEnd(40, "0");
const reviews = `POST ${root}/pulls/12/reviews`;

function pushWhileWaiting(pull: FakePullRequest) {
  const waits: string[] = [];
  pull.onWait = () => {
    waits.push(pull.head);
    pull.head = nextCommit;
  };
  return waits;
}

describe("a review while GitHub limits requests", () => {
  it("posts its findings after the wait", async () => {
    const pull = makePullRequest();
    limitOnce(pull, { route: reviews });
    const { answer, log } = await runPost(
      pull,
      makeResult({ findings: [twiceSaved] }),
      { fix: false },
    );
    expect([answer, log.includes("rate limit")]).toEqual([undefined, false]);
    expect(pull.threads).toHaveLength(1);
    expect(checksOf(pull)[0]?.conclusion).toBe("failure");
  });

  it("never waits with the approval, because a new commit could inherit it", async () => {
    const pull = makePullRequest();
    const waits = pushWhileWaiting(pull);
    limitOnce(pull, { route: reviews });
    const { answer } = await runPost(pull, makeResult());
    expect([waits, pull.reviews]).toEqual([[], []]);
    expect(answer?.error).toContain("Run this job again.");
  });

  it("never waits between the last look at the commit and the approval", async () => {
    const route = `GET ${root}/compare/base...${headSha}`;
    const counted = makePullRequest();
    const looks: string[] = [];
    counted.isLimited = ({ method, path }) => {
      if (`${method} ${path}` === route) looks.push(path);
      return false;
    };
    await runPost(counted, makeResult());

    const pull = makePullRequest();
    const waits = pushWhileWaiting(pull);
    limitOnce(pull, { after: looks.length - 1, route });
    const { answer } = await runPost(pull, makeResult());
    expect([waits, pull.reviews]).toEqual([[], []]);
    expect(answer?.error).toContain("Run this job again.");
  });

  it("doesn't wait after the approval, so the job that takes it back can start", async () => {
    const pull = makePullRequest();
    const waits = pushWhileWaiting(pull);
    limitOnce(pull, { route: `POST ${root}/check-runs` });
    const { answer } = await runPost(pull, makeResult());
    expect(pull.reviews.map(({ state }) => state)).toEqual(["APPROVED"]);
    expect(waits).toEqual([]);
    expect(answer?.error).toContain("Run this job again.");
  });

  it("doesn't blame a permission when the limit stops a fix", async () => {
    const pull = makeFixable();
    pull.isLimited = ({ body }) =>
      JSON.stringify(body ?? "").includes("createCommitOnBranch");
    const { answer } = await runPost(
      pull,
      makeResult({ findings: [twiceSaved] }),
    );
    expect(pull.commits).toEqual([]);
    expect(answer?.error).toContain("GitHub did not take the fix");
    expect(answer?.error).toContain("Run this job again.");
    expect(answer?.error).not.toContain("contents: write");
  });
});

describe("the job that takes an old approval back", () => {
  async function takeBackWhile(isLimited: FakePullRequest["isLimited"]) {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    pull.head = nextCommit;
    pull.isLimited = isLimited;
    const waits = pushWhileWaiting(pull);
    const ctx = makeCtx();
    await ctx.fs.writeFile("/event.json", '{"action":"synchronize"}');
    const { deps } = connectDeps(pull, {
      event: "pull_request_target",
      withApp: true,
    });
    await handleTakeBack(ctx, { pullRequest: "12" }, deps);
    return { states: pull.reviews.map(({ state }) => state), waits };
  }

  it("waits and takes it back", async () => {
    const asked: string[] = [];
    const { states, waits } = await takeBackWhile(
      ({ path }) => path.endsWith("/dismissals") && asked.push(path) === 1,
    );
    expect(states).toEqual(["DISMISSED"]);
    expect(waits).toHaveLength(1);
  });

  it("waits no longer in all with two tokens than with one", async () => {
    const { waits } = await takeBackWhile(({ path }) =>
      path.endsWith("/dismissals"),
    );
    expect(waits).toHaveLength(2);
  });
});
