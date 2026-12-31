import { describe, expect, it } from "bun:test";
import { extractFlowMeta } from "./flowMeta.js";

describe("extractFlowMeta — a list of targets", () => {
  it("should read every target of a list, in order", () => {
    expect(
      extractFlowMeta(
        `flow("Login", { target: ["macOS - Any Mac (Latest)", 'Windows 11 - Desktop',] }, x)`,
      ),
    ).toEqual({
      name: "Login",
      target: undefined,
      targets: ["macOS - Any Mac (Latest)", "Windows 11 - Desktop"],
    });
  });

  it("should read a list that spans lines", () => {
    expect(
      extractFlowMeta(
        `flow(\n  "Login",\n  {\n    target: [\n      "macOS - Any Mac (Latest)",\n      "Windows 11 - Desktop",\n    ],\n  },\n  x,\n)`,
      ).targets,
    ).toEqual(["macOS - Any Mac (Latest)", "Windows 11 - Desktop"]);
  });

  it("should read a list with one entry as that target", () => {
    expect(
      extractFlowMeta(`flow("Login", { target: ["Web - Firefox"] }, x)`),
    ).toEqual({ name: "Login", target: "Web - Firefox" });
  });

  it("should read past a commented-out entry", () => {
    expect(
      extractFlowMeta(
        `flow("Login", {\n  target: [\n    "Web - Firefox",\n    // "Web - Chrome",\n    /* "Web - Safari", */\n  ],\n}, x)`,
      ),
    ).toEqual({ name: "Login", target: "Web - Firefox" });
  });

  it("should not read a comma inside a comment as a separator", () => {
    expect(
      extractFlowMeta(
        `flow("Login", {\n  target: ["Web - Firefox" // preferred, stable\n  ],\n}, x)`,
      ),
    ).toEqual({ name: "Login", target: "Web - Firefox" });
  });

  it("should read no list when an entry is not a string literal", () => {
    expect(
      extractFlowMeta(
        `flow("Login", { target: ["macOS - Any Mac (Latest)", windows] }, x)`,
      ),
    ).toEqual({ name: "Login", target: undefined });
  });
});
