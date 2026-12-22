import { parseSpec } from "@claudevid/core";
import { describe, expect, it } from "vitest";
import { subFrameTime } from "../src/index.js";

const ok = { type: "scene", src: "scenes/a.html", width: 1920, height: 1080 };

const parses = (layer: object) =>
  parseSpec({ version: 1, width: 10, height: 10, fps: 10, scenes: [{ id: "a", duration: 1, layers: [layer] }] });

describe("a scene layer in parseSpec", () => {
  it("accepts params, cues and blur (AC1)", () => {
    const layer = { ...ok, params: { tokens: ["a"] }, cues: { ask: 1.5 }, blur: 4, x: "center", start: 1 };
    expect(parses(layer).ok).toBe(true);
  });
  it.each([
    ["http URL", { src: "https://example.com/a.html" }],
    ["file URL", { src: "file:///etc/passwd" }],
    ["data URL", { src: "data:text/html,x" }],
    ["blur 0", { blur: 0 }],
    ["blur 9", { blur: 9 }],
    ["text cue", { cues: { ask: "soon" } }],
    ["negative cue", { cues: { ask: -1 } }],
  ])("rejects %s (AC1)", (_name, change) => {
    expect(parses({ ...ok, ...change }).ok).toBe(false);
  });
});

describe("subFrameTime", () => {
  it("spreads sub-frames over half a frame", () => {
    expect([0, 1, 2, 3].map((i) => subFrameTime(i, 2, 10))).toEqual([0, 0.025, 0.1, 0.125]);
    expect(subFrameTime(7, 1, 10)).toBeCloseTo(0.7);
  });
});
