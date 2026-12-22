// Every example under templates/scenes, opened in Chrome; skipped without it.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchChrome, openScenePage } from "../src/browser.js";
import { hasChrome } from "./chrome.js";
import { sceneLayerSchema } from "../src/index.js";

const root = fileURLToPath(new URL("../../../templates/scenes/", import.meta.url));
const examples = readdirSync(root).filter((name) => name.endsWith(".json"));

function load(name: string) {
  const spec = JSON.parse(readFileSync(root + name, "utf8"));
  const layer = sceneLayerSchema.parse(spec.scenes[0].layers[0]);
  return { ...layer, src: root + layer.src, width: 640, height: 360 };
}

describe.skipIf(!hasChrome)("example scenes", () => {
  let browser: Browser;
  beforeAll(async () => {
    browser = await launchChrome();
  });
  afterAll(async () => {
    await browser?.close();
  });

  it("covers all three styles", () => {
    expect(examples).toEqual(["attention-3d.json", "attention-cartoon.json", "attention-realistic.json"]);
  });

  it.each(examples)("%s draws a moving picture that depends on time alone", async (name) => {
    const page = await openScenePage(browser, load(name));
    const first = await page.capture(12);
    const second = await page.capture(12.5);
    expect(second.equals(first)).toBe(false);
    await page.capture(20);
    expect((await page.capture(12)).equals(first)).toBe(true);
    await page.close();
  }, 60_000);

  const badWeights = [[0.5, 0.5], [1.2, -0.1, -0.1, 0, 0], [0.5, 0.5, 0.5, 0, 0], ["1", 0, 0, 0, 0]];
  it.each(examples.flatMap((name) => badWeights.map((weights) => [name, weights] as const)))(
    "%s refuses weights %j",
    async (name, weights) => {
      const layer = load(name);
      const bad = { ...layer, params: { ...layer.params, weights } };
      await expect(openScenePage(browser, bad)).rejects.toThrow(/params\.weights must/);
    },
    60_000,
  );

  it.each([0, 1.5, "24"])("the realistic example refuses %j samples", async (samples) => {
    const layer = load("attention-realistic.json");
    const bad = { ...layer, params: { ...layer.params, samples } };
    await expect(openScenePage(browser, bad)).rejects.toThrow(/samples must/);
  }, 60_000);
});
