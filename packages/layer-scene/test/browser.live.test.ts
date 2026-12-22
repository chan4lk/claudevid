// Needs Google Chrome (or CLAUDEVID_CHROME); skipped without it.
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileUnder, launchChrome, openScenePage } from "../src/browser.js";
import { hasChrome } from "./chrome.js";

const fixture = (name: string) => fileURLToPath(new URL(`fixtures/scene/${name}`, import.meta.url));
const layer = (name: string, more = {}) =>
  ({ type: "scene" as const, src: fixture(name), width: 160, height: 90, ...more });

it("fileUnder stays inside its root (AC5)", () => {
  const root = fileURLToPath(new URL("fixtures/scene", import.meta.url));
  expect(fileUnder(root, "moving.html")).toBe(fixture("moving.html"));
  for (const bad of ["../outside.txt", "", ".", "missing.html"]) expect(fileUnder(root, bad)).toBeNull();
});

describe.skipIf(!hasChrome)("scene pages in Chrome", () => {
  let browser: Browser;
  beforeAll(async () => {
    browser = await launchChrome();
  });
  afterAll(async () => {
    await browser?.close();
  });

  it("gives identical frames in any order, and follows params (AC3, AC6)", async () => {
    const page = await openScenePage(browser, layer("moving.html", { params: { speed: 50 } }));
    const a = [await page.capture(0.5), await page.capture(1.5)];
    const b = [await page.capture(1.5), await page.capture(0.5)];
    expect(a[0]!.equals(b[1]!)).toBe(true);
    expect(a[1]!.equals(b[0]!)).toBe(true);
    const canvas = createCanvas(160, 90);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(await loadImage(a[1]!), 0, 0);
    expect(ctx.getImageData(95, 45, 1, 1).data[0]).toBeGreaterThan(240);
    expect(ctx.getImageData(60, 45, 1, 1).data[0]).toBeLessThan(15);
    await page.close();
  });

  it("waits for a scene defined after load, and for its ready promise", async () => {
    const page = await openScenePage(browser, layer("late.html"));
    expect(page.duration).toBe(1);
    await page.close();
  });

  it("opens a .htm page", async () => {
    const page = await openScenePage(browser, layer("short.htm"));
    expect(page.duration).toBe(3);
    await page.close();
  });

  it("reaches only its own folder (AC5)", async () => {
    // The page throws "reached: …" if anything but its own file answers; otherwise the attempts are reported.
    await expect(openScenePage(browser, layer("isolation.html"))).rejects.toThrow(/isolation\.html": (blocked|file not found)/);
  });

  it.each(["no-scene.html", "never-ready.html"])("gives up on %s and names it (AC7)", async (name) => {
    await expect(openScenePage(browser, layer(name), 500)).rejects.toThrow(new RegExp(`${name}.*no window.scene, or its ready`));
  });

  it.each([
    ["throws.html", "boom"],
    ["never.html", "bad start"],
    ["missing.html", "file not found"],
    ["late-timer.html", "late boom"],
    ["late-promise.html", "late rejection"],
    ["late-image.html", "file not found.*gone.png"],
    ["shader-load.html", "Shader Error"],
    ["shader-seek.html", "Shader Error"],
    ["console-error.html", "texture lost"],
    ["empty-error.html", "without a message"],
    ["empty-then-real.html", "texture lost"],
    ["empty-throw.html", "without a message|Error"],
    ["reject-image.html", "file not found.*gone.png"],
    ["missing-image.html", "file not found.*logo.png"],
    ["bad-escape.html", "could not load.*100%.png"],
    ["bad-utf8.html", "could not load.*%E0%A4%A"],
    ["escaping-image.html", "file not found.*outside"],
    ["remote-image.html", "blocked https://example.com/a.png"],
    ["socket-load.html", "blocked ws://example.com/a"],
    ["socket-secure.html", "blocked wss://example.com/b"],
    ["socket-seek.html", "blocked wss://example.com/c"],
  ])("names the scene when %s fails (AC7)", async (name, reason) => {
    const run = openScenePage(browser, layer(name)).then((page) => page.capture(0.5));
    await expect(run).rejects.toThrow(new RegExp(`${name}.*${reason}`));
  }, 40_000);
});

describe.skipIf(!hasChrome || process.getuid?.() === 0)("files the system refuses to read (AC7)", () => {
  const dir = mkdtempSync(join(tmpdir(), "scene-locked-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it.each([
    ["an asset", "locked.png"],
    ["the page itself", "page.html"],
  ])("%s", async (_name, locked) => {
    const page = join(dir, "page.html");
    for (const name of ["page.html", "locked.png"]) rmSync(join(dir, name), { force: true });
    writeFileSync(page, '<!doctype html><img src="locked.png"><script>window.scene={duration:1,seek(){}}</script>');
    writeFileSync(join(dir, "locked.png"), "x");
    chmodSync(join(dir, locked), 0);
    const browser = await launchChrome();
    try {
      await expect(openScenePage(browser, { ...layer("x"), src: page })).rejects.toThrow(
        new RegExp(`page\\.html": could not load .*${locked}.*EACCES`),
      );
    } finally {
      await browser.close();
    }
  });
});

it("names the fix when Chrome is missing (AC7)", async () => {
  const before = process.env.CLAUDEVID_CHROME;
  process.env.CLAUDEVID_CHROME = "/nonexistent/chrome";
  try {
    await expect(launchChrome()).rejects.toThrow(/CLAUDEVID_CHROME/);
  } finally {
    if (before === undefined) delete process.env.CLAUDEVID_CHROME;
    else process.env.CLAUDEVID_CHROME = before;
  }
});
