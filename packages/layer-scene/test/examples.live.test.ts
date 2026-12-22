// Every example under templates/scenes, opened in Chrome; skipped without it.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createCanvas, loadImage } from "@napi-rs/canvas";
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

/** The picture as 64 x 36 blocks, to compare renders of different sizes. */
async function blocks(jpeg: Buffer): Promise<Uint8ClampedArray> {
  const canvas = createCanvas(64, 36);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(await loadImage(jpeg), 0, 0, 64, 36);
  return ctx.getImageData(0, 0, 64, 36).data;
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

  it.each(examples)("%s shows the same whole picture at any size", async (name) => {
    const seen: Uint8ClampedArray[] = [];
    for (const [width, height] of [[1920, 1080], [1280, 720], [640, 360]] as const) {
      const page = await openScenePage(browser, { ...load(name), width, height });
      seen.push(await blocks(await page.capture(12)));
      await page.close();
    }
    for (const small of seen.slice(1)) {
      const difference = small.reduce((sum, value, i) => sum + Math.abs(value - seen[0]![i]!), 0) / small.length;
      expect(difference).toBeLessThan(6);
    }
  }, 60_000);

  it.each(examples)("%s follows its tokens, weights and cues (AC11)", async (name) => {
    const layer = load(name);
    const frame = async (params: object, cues: object) => {
      const page = await openScenePage(browser, {
        ...layer,
        params: { ...layer.params, ...params },
        cues: { ...layer.cues, ...cues },
      });
      const shot = await page.capture(12);
      await page.close();
      return shot;
    };
    const usual = await frame({}, {});
    expect((await frame({}, {})).equals(usual)).toBe(true);
    const later = Object.fromEntries(Object.entries(layer.cues!).map(([cue, at]) => [cue, at + 1]));
    const variants = [
      await frame({ tokens: ["පූසා", "පැදුර", "මත", "වාඩි", "ශ්\u200dරී"] }, {}),
      await frame({ weights: [0.6, 0.1, 0.1, 0.1, 0.1] }, {}),
      await frame({}, later),
    ];
    for (const shot of variants) expect(shot.equals(usual)).toBe(false);
  }, 60_000);

  it.each(examples.flatMap((name) => [3, 4, 6, 8].map((count) => [name, count] as const)))(
    "%s needs no weights for %i tokens",
    async (name, count) => {
      const layer = load(name);
      const tokens = Array.from({ length: count }, (_, i) => `$&${i}`);
      const page = await openScenePage(browser, { ...layer, params: { tokens } });
      await page.capture(12);
      await page.close();
    },
    60_000,
  );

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
