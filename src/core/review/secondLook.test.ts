import { expect, it } from "bun:test";

import { noteSettled } from "./secondLook.js";
import type { FindingState } from "./state.js";

const make = (id: string, status: FindingState["status"]): FindingState => ({
  file: "src/a.ts",
  id,
  level: "blocking",
  line: 2,
  status,
  title: "Orders vanish",
});

it("notes only what was settled since the last look", () => {
  const noted = noteSettled(
    { commit: "c0ffee1", settledSince: ["by-the-check-before"] },
    {
      before: [
        make("before-the-look", "fixed"),
        make("by-the-check-before", "answered"),
        make("now", "disputed"),
        make("still-open", "open"),
      ],
      now: [
        make("before-the-look", "fixed"),
        make("by-the-check-before", "answered"),
        make("now", "fixed"),
        make("still-open", "open"),
      ],
    },
  );
  expect(noted.settledSince).toEqual(["by-the-check-before", "now"]);
});
