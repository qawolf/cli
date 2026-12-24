import type {
  FakeCall,
  makeFakeGitHub,
} from "~/shell/github/fakeGitHub.testUtils.js";

import type { FakePullRequest } from "./pullRequest.testUtils.js";

type Handlers = Parameters<typeof makeFakeGitHub>[0];

const tooMany = {
  body: { message: "You have exceeded a secondary rate limit." },
  status: 403,
};

export function limitRequests(
  pull: FakePullRequest,
  handlers: Handlers,
): Handlers {
  return new Proxy(handlers, {
    get(target, route: string) {
      const handler = target[route];
      if (handler === undefined) return undefined;
      return (call: FakeCall) => {
        if (pull.isLimited(call)) return tooMany;
        return typeof handler === "function" ? handler(call) : handler;
      };
    },
  });
}

export function limitOnce(
  pull: FakePullRequest,
  { after = 0, route }: { after?: number; route: string },
) {
  const seen: string[] = [];
  pull.isLimited = ({ method, path }) =>
    `${method} ${path}` === route && seen.push(route) === after + 1;
}
