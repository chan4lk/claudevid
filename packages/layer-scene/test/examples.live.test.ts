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

  it.each(
    ["attention-cartoon.json", "attention-realistic.json"].flatMap((name) => [
      [name, 640, 640] as const,
      [name, 640, 1136] as const,
      [name, 1000, 360] as const,
    ]),
  )("%s keeps its whole 16:9 picture in %i x %i", async (name, width, height) => {
    const capture = async (size: object) => {
      const page = await openScenePage(browser, { ...load(name), ...size });
      const shot = await page.capture(12);
      await page.close();
      return shot;
    };
    const middle = createCanvas(640, 360);
    middle.getContext("2d").drawImage(await loadImage(await capture({ width, height })), -(width - 640) / 2, -(height - 360) / 2);
    const [whole, inside] = [await blocks(await capture({})), await blocks(middle.toBuffer("image/jpeg"))];
    const difference = whole.reduce((sum, value, i) => sum + Math.abs(value - inside[i]!), 0) / whole.length;
    expect(difference).toBeLessThan(3);
  }, 60_000);

  it.each([[640, 360], [640, 640], [640, 1136]])("the 3D example keeps its colours in %i x %i", async (width, height) => {
    const page = await openScenePage(browser, { ...load("attention-3d.json"), width, height });
    const image = await loadImage(await page.capture(5)); // a wide shot, with the camera far away
    await page.close();
    const canvas = createCanvas(width, height);
    canvas.getContext("2d").drawImage(image, 0, 0);
    const { data } = canvas.getContext("2d").getImageData(0, 0, width, height);
    let green = 0; // the last token's cube
    for (let i = 0; i < data.length; i += 4) if (data[i + 1]! > 150 && data[i]! < 110 && data[i + 2]! < 170) green++;
    expect(green).toBeGreaterThan(100);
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

  const pages = readdirSync(root).filter((name) => name.endsWith(".html"));
  it.each(pages.flatMap((page) => examples.map((spec) => [page, spec] as const)))(
    "%s runs with the values of %s (AC16)",
    async (page, spec) => {
      const opened = await openScenePage(browser, { ...load(spec), src: root + page });
      for (const t of [0, 7, 12, 20, 23.9]) await opened.capture(t);
      await opened.close();
    },
    60_000,
  );

  it.each(pages)("%s shows every shared label (AC16)", async (page) => {
    const frames = async (labels: object) => {
      const layer = load("attention-3d.json");
      const opened = await openScenePage(browser, { ...layer, src: root + page, params: { ...layer.params, labels } });
      const shots = [];
      for (const t of [2.5, 7, 11.7, 14, 19]) shots.push(await opened.capture(t));
      await opened.close();
      return shots;
    };
    const usual = await frames({});
    const unseen = [];
    for (const name of ["tokens", "prefill", "attention", "blend", "decode", "cache", "model", "weights"]) {
      const changed = await frames({ [name]: "වචන {token}" });
      if (changed.every((shot, i) => shot.equals(usual[i]!))) unseen.push(name);
    }
    expect(unseen).toEqual(page === "attention-realistic.html" ? ["blend"] : []); // it has one caption for both beats
  }, 60_000);

  it.each(pages)("%s places a missing cue after the one before it (AC16)", async (page) => {
    const usual = load("attention-3d.json");
    for (const cues of [{ attention: 12 }, { blend: 20 }, { prefill: 9 }, { decode: 25 }, {}] as Record<string, number>[]) {
      const opened = await openScenePage(browser, { ...usual, src: root + page, cues });
      await opened.capture(13);
      await opened.close();
    }
    await expect(openScenePage(browser, { ...usual, src: root + page, cues: { prefill: 9, attention: 6 } })).rejects.toThrow(
      /cues\.attention is 6 s, but must be at least/,
    );
  }, 60_000);

  it.each(["*", "a*b", "**", "$&"])("the realistic caption shows the token %j as it is", async (token) => {
    const layer = load("attention-realistic.json");
    const page = await openScenePage(browser, { ...layer, params: { tokens: ["a", "b", token] } });
    const caption = browser.contexts().at(-1)!.pages()[0]!.locator(".caption", { hasText: "looks back" });
    expect(await caption.textContent()).toBe(`Attention: “${token}” looks back`);
    expect(await caption.locator("b").allTextContents()).toEqual(["Attention:"]);
    await page.close();
  }, 60_000);

  const shared = ["tokens", "prefill", "attention", "blend", "decode", "cache", "model", "weights"];
  it.each(pages.flatMap((page) => ["", " "].map((text) => [page, text] as const)))("%s plays to its end with every shared label set to %j", async (page, text) => {
    const opened = await openScenePage(browser, {
      ...load("attention-3d.json"), src: root + page, cues: {}, params: { labels: Object.fromEntries(shared.map((name) => [name, text])) },
    });
    for (const t of [1, 6, 11, 14, 18, 23]) await opened.capture(t);
    await opened.close();
  }, 60_000);

  it.each([
    ["{key|c}", "{token}", "{key|c}"],
    ["{query|c}", "say {token} now", "say {query|c} now"],
    ["a|b}", "{key|{token}}", "{key|a|b}}"],
    ["{key|c}", "{query|{token}}", "{query|{key|c}}"],
  ])("the cartoon caption shows the token %j in %j as it is, not as a mark", async (token, label, asMark) => {
    const layer = load("attention-cartoon.json");
    const shoot = async (prefill: string) => {
      const page = await openScenePage(browser, { ...layer, params: { tokens: ["a", "b", token], labels: { prefill } } });
      const frame = await page.capture(6.5);
      await page.close();
      return Buffer.from(frame);
    };
    const shown = await shoot(label);
    expect(shown.equals(await shoot(label))).toBe(true);
    expect(shown.equals(await shoot(asMark))).toBe(false);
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

  const badWords = [["tokens", "hello"], ["tokens", "hi there"], ["tokens", 5], ["tokens", ["a", " ", "c"]], ["tokens", ["a", 2, "c"]], ["tokens", ["a", "b"]],
    ["output", "x"], ["output", []], ["output", ["a", null]], ["output", ["a", "b", "c", "d", "e"]]] as const;
  it.each(examples.flatMap((name) => badWords.map(([param, value]) => [name, param, value] as const)))(
    "%s refuses %s %j",
    async (name, param, value) => {
      const layer = load(name);
      const bad = { ...layer, params: { ...layer.params, weights: undefined, [param]: value } };
      await expect(openScenePage(browser, bad)).rejects.toThrow(new RegExp(`params\\.${param} must`));
    },
    60_000,
  );

  it.each([0, 1.5, "24"])("the realistic example refuses %j samples", async (samples) => {
    const layer = load("attention-realistic.json");
    const bad = { ...layer, params: { ...layer.params, samples } };
    await expect(openScenePage(browser, bad)).rejects.toThrow(/samples must/);
  }, 60_000);
});
