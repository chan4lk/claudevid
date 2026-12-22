// Every example under templates/scenes, opened in Chrome; skipped without it.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchChrome, openScenePage } from "../src/browser.js";
import { sceneLayerSchema } from "../src/index.js";

const root = fileURLToPath(new URL("../../../templates/scenes/", import.meta.url));
const examples = readdirSync(root).filter((name) => name.endsWith(".json"));
const chrome =
  process.env.CLAUDEVID_CHROME !== undefined ||
  existsSync("/Applications/Google Chrome.app") ||
  existsSync("/opt/google/chrome/chrome");

function load(name: string) {
  const spec = JSON.parse(readFileSync(root + name, "utf8"));
  const layer = sceneLayerSchema.parse(spec.scenes[0].layers[0]);
  return { ...layer, src: root + layer.src, width: 640, height: 360 };
}

describe.skipIf(!chrome)("example scenes", () => {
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

  it.each(examples)("%s refuses weights that do not fit the tokens", async (name) => {
    const layer = load(name);
    const bad = { ...layer, params: { ...layer.params, weights: [0.5, 0.5] } };
    await expect(openScenePage(browser, bad)).rejects.toThrow(/weight/i);
  }, 60_000);
});
