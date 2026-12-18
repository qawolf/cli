import { describe, expect, it } from "bun:test";
import { resolveAvdName } from "./runAndroidFlowUtils.js";

describe("resolveAvdName", () => {
  it("should resolve a list with one entry as that target", () => {
    const target = "Android - Pixel 9 (Android 15)";
    expect(resolveAvdName({ target: [target] })).toBe(resolveAvdName(target));
  });
});
