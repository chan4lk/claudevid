// Needs Google Chrome (or CLAUDEVID_CHROME); skipped without it.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileUnder, launchChrome, openScenePage } from "../src/browser.js";

const fixture = (name: string) => fileURLToPath(new URL(`fixtures/scene/${name}`, import.meta.url));
const layer = (name: string, more = {}) =>
  ({ type: "scene" as const, src: fixture(name), width: 160, height: 90, ...more });
const chrome =
  process.env.CLAUDEVID_CHROME !== undefined ||
  existsSync("/Applications/Google Chrome.app") ||
  existsSync("/opt/google/chrome/chrome");

it("fileUnder stays inside its root (AC5)", () => {
  const root = fileURLToPath(new URL("fixtures/scene", import.meta.url));
  expect(fileUnder(root, "moving.html")).toBe(fixture("moving.html"));
  for (const bad of ["../outside.txt", "", ".", "missing.html"]) expect(fileUnder(root, bad)).toBeNull();
});

describe.skipIf(!chrome)("scene pages in Chrome", () => {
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

  it("reaches only its own folder (AC5)", async () => {
    const page = await openScenePage(browser, layer("isolation.html"));
    await page.close();
  });

  it.each([
    ["throws.html", "boom"],
    ["never.html", "bad start"],
    ["missing.html", "file not found"],
  ])("names the scene when %s fails (AC7)", async (name, reason) => {
    const run = openScenePage(browser, layer(name)).then((page) => page.capture(0.5));
    await expect(run).rejects.toThrow(new RegExp(`${name}.*${reason}`));
  }, 40_000);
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
