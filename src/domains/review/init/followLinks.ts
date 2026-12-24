import { maxLinks } from "~/domains/review/pullRequest/readReviewSkill.js";

type Walk = {
  ahead: readonly string[];
  behind: readonly string[];
  links: ReadonlyMap<string, string>;
  linksLeft: number;
};

function walk(steps: Walk): string | undefined {
  const { behind, links, linksLeft } = steps;
  const [next, ...ahead] = steps.ahead;
  if (next === undefined) return behind.join("/");
  if (next === "" || next === ".") return walk({ ...steps, ahead });
  if (next === "..")
    return behind.length === 0
      ? undefined
      : walk({ ...steps, ahead, behind: behind.slice(0, -1) });
  const here = [...behind, next];
  const target = links.get(here.join("/"));
  if (target === undefined) return walk({ ...steps, ahead, behind: here });
  if (linksLeft === 0) return undefined;
  return walk({
    ...steps,
    ahead: [...target.split("/"), ...ahead],
    linksLeft: linksLeft - 1,
  });
}

export const followLinks = ({
  links,
  path,
}: {
  links: ReadonlyMap<string, string>;
  path: string;
}): string | undefined =>
  walk({ ahead: path.split("/"), behind: [], links, linksLeft: maxLinks });
