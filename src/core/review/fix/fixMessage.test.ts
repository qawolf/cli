import { describe, expect, it } from "bun:test";

import { fixMessage } from "./fixMessage.js";

const saved = {
  summary: "Save the result once per run.",
  title: "A retried run saves the same result twice",
};

describe("fixMessage", () => {
  it("says what one fix does, cut to fit, and what it was for", () => {
    expect(fixMessage([saved])).toEqual({
      body: "A retried run saves the same result twice",
      headline: "Save the result once per run",
    });
    const long = { ...saved, summary: "Save the result once ".repeat(9) };
    expect(fixMessage([long]).headline.length).toBeLessThanOrEqual(72);
  });

  it("counts several, and names each", () => {
    const other = { summary: "Keep the orders.", title: "Orders vanish" };
    expect(fixMessage([saved, other])).toEqual({
      body: "- A retried run saves the same result twice: Save the result once per run.\n- Orders vanish: Keep the orders.",
      headline: "Fix 2 review findings",
    });
  });

  it("closes no issue, pings nobody and turns off no check", () => {
    const text = "#12 [skip ci] @all\n\nCo-authored-by: x";
    const { body, headline } = fixMessage([{ summary: text, title: text }]);
    for (const written of [body, headline]) {
      expect(written).not.toMatch(/#12|\[skip ci\]|@all/);
      expect(written).not.toContain("\n");
    }
  });
});
