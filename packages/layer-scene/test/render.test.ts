import { compileTimeline, parseSpec } from "@claudevid/core";
import { expect, it } from "vitest";
import { prepareSceneLayers } from "../src/index.js";

function timeline(type: "scene" | "rect") {
  const layer = { type, src: "a.html", width: 10, height: 10, fill: "#ffffff" };
  const parsed = parseSpec({ version: 1, width: 10, height: 10, fps: 10, scenes: [{ id: "a", duration: 1, layers: [layer] }] });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics));
  return compileTimeline(parsed.spec);
}

it("allows one render at a time per timeline with scene layers", async () => {
  const one = timeline("scene");
  const first = prepareSceneLayers(one, 10);
  expect(() => prepareSceneLayers(one, 10)).toThrow(/already being rendered/);
  await prepareSceneLayers(timeline("scene"), 10).dispose();
  await first.dispose();
  const second = prepareSceneLayers(one, 10);
  await first.dispose(); // a repeat must not release the second render's hold
  expect(() => prepareSceneLayers(one, 10)).toThrow(/already being rendered/);
  await second.dispose();
});

it("does not limit timelines without scene layers", () => {
  const plain = timeline("rect");
  prepareSceneLayers(plain, 10);
  expect(() => prepareSceneLayers(plain, 10)).not.toThrow();
});
