import { describe, expect, it } from "bun:test";

import { findRiskAreas } from "./findRiskAreas.js";

const paths = (files: string[], codeowners?: string) =>
  findRiskAreas({ codeowners, files }).flatMap((area) => area.paths);

describe("findRiskAreas", () => {
  it("names the folders that look like money, access, data and infrastructure", () => {
    expect(
      paths([
        "src/billing/charge.ts",
        "src/auth/session.ts",
        "db/migrate/001.rb",
        "deploy/main.tf",
      ]),
    ).toEqual(["src/billing/", "src/auth/", "db/migrate/", "deploy/"]);
  });

  it("leaves out what it isn't sure about", () => {
    expect(
      paths([
        "test/auth/session.test.ts",
        "docs/billing/how.md",
        "src/authors/list.ts",
        "auth.ts",
      ]),
    ).toEqual([]);
  });

  it("takes a security team's paths from CODEOWNERS, once", () => {
    const codeowners =
      "* @acme/security\n/src/billing/ @acme/security\n/keys/ @acme/security\n/web/ @acme/web\n";
    expect(paths(["src/billing/a.ts"], codeowners)).toEqual([
      "src/billing/",
      "keys/",
    ]);
  });

  it("shortens a long list to folder names", () => {
    const files = [1, 2, 3, 4, 5, 6].map((n) => `apps/a${String(n)}/auth/x.ts`);
    expect(paths(files)).toEqual(["**/auth/"]);
  });

  it("drops a path that would break out of the Markdown or the YAML", () => {
    expect(paths(["a`b/auth/x.ts", 'a"b/auth/x.ts'])).toEqual([]);
    expect(paths([], "/my\\ keys/ @acme/security\n")).toEqual([]);
  });
});
