import { describe, expect, it } from "bun:test";

import { findNotices, readNotify } from "./notify.js";

const noticesFor = (section: string, paths: string[], author = "casey") =>
  findNotices({ author, paths, rules: readNotify(section).rules });

describe("the review skill's Notify list", () => {
  it("tells everyone whose path changed, and nobody else", () => {
    const skill = `# Code review

## Notify

- \`/src/billing/\`, \`*.sql\`: @acme/payments, @riley
- \`/docs/\`: @jperl

## Learned from our pull requests

- \`/src/\`: @not-in-the-list
`;
    expect(noticesFor(skill, ["src/billing/charge.ts"])).toEqual([
      { about: ["`/src/billing/`"], handle: "acme/payments" },
      { about: ["`/src/billing/`"], handle: "riley" },
    ]);
    expect(noticesFor(skill, ["src/app.ts"])).toEqual([]);
  });

  it("names a person once, for every line that matches", () => {
    const skill =
      "## Notify\n- `/db/`: @riley and @jperl. Check the index.\n- `*.sql`: @Riley\n";
    expect(noticesFor(skill, ["db/a.sql"])).toEqual([
      { about: ["`/db/`: Check the index", "`*.sql`"], handle: "riley" },
      { about: ["`/db/`: Check the index"], handle: "jperl" },
    ]);
  });

  it("doesn't tell the author about their own change", () => {
    const skill = "## Notify\n- `/db/`: @Casey, @riley\n";
    expect(noticesFor(skill, ["db/a.sql"]).map(({ handle }) => handle)).toEqual(
      ["riley"],
    );
  });

  it("reads a path with an @ in it as a path", () => {
    const skill = "## Notify\n- `/packages/@acme/ui/`: @riley\n";
    expect(noticesFor(skill, ["packages/@acme/ui/a.ts"])).toEqual([
      { about: ["`/packages/@acme/ui/`"], handle: "riley" },
    ]);
  });

  it("reads a line without a bullet, as the generated skill shows it", () => {
    const skill = "## Notify\n\n`/db/`: @riley\n";
    expect(noticesFor(skill, ["db/a.sql"])).toEqual([
      { about: ["`/db/`"], handle: "riley" },
    ]);
  });

  it("reports the lines that it can't use", () => {
    const skill =
      "## Notify\n\nWho hears about what:\n\n- /db/: @riley\n`/db/`: the data team\n- `/api/`: @riley\r\n";
    const { rules, unreadLines } = readNotify(skill);
    expect(rules).toHaveLength(1);
    expect(unreadLines).toEqual(["/db/: @riley", "`/db/`: the data team"]);
  });

  it("tells nobody without the list", () => {
    expect(readNotify("# Code review\n\nWe notify people.\n")).toEqual({
      rules: [],
      unreadLines: [],
    });
  });
});
