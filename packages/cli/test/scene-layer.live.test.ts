// Real Chrome and FFmpeg; skipped when either is missing.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSpec } from "@claudevid/core";
import { afterAll, describe, expect, it, vi } from "vitest";
import "../src/index.js";
import { hasChrome } from "../../layer-scene/test/chrome.js";
import { runRenderPipeline } from "../src/render-pipeline.js";

const fixture = (name: string) =>
  fileURLToPath(new URL(`../../layer-scene/test/fixtures/scene/${name}`, import.meta.url));
const ready =
  spawnSync("ffmpeg", ["-version"]).status === 0 && hasChrome;
const dir = mkdtempSync(join(tmpdir(), "scene-layer-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

async function render(name: string, layer: object, extra: object[] = [], fps = 10): Promise<string> {
  const parsed = parseSpec({
    version: 1, width: 320, height: 180, fps, background: "#000000",
    scenes: [{ id: "s", duration: 1, layers: [{ type: "scene", src: fixture(name), x: 0, y: 0, width: 160, height: 90, ...layer }, ...extra] }],
  });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics));
  const out = join(dir, `${Math.random()}.mp4`);
  await runRenderPipeline(parsed.spec, { profileName: "final", outputPath: out });
  return out;
}
const rgb = (file: string, frame: number) =>
  execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vf",
    `select=eq(n\\,${frame}),scale=in_color_matrix=bt709:in_range=tv,format=rgb24`, "-frames:v", "1", "-f", "rawvideo", "-"]);
const at = (px: Buffer, x: number, y: number) => [...px.subarray((y * 320 + x) * 3, (y * 320 + x) * 3 + 3)];

describe.skipIf(!ready)("scene layer through the render pipeline", () => {
  it("moves without any animation, at its x/y, under later layers (AC3, AC4)", async () => {
    const rect = { type: "rect", x: 160, y: 60, width: 20, height: 20, fill: "#ff0000" };
    const file = await render("moving.html", { x: 100, y: 50, params: { speed: 100 } }, [rect]);
    const first = rgb(file, 0), later = rgb(file, 5);
    expect(at(first, 120, 120)[0]).toBeGreaterThan(200);
    expect(at(later, 120, 120)[0]).toBeLessThan(50);
    expect(at(later, 170, 120)[0]).toBeGreaterThan(200);
    expect(at(first, 170, 70)[0]).toBeGreaterThan(200);
    expect(at(later, 170, 70)[1]).toBeLessThan(80);
  });

  it("counts the page's time from the layer's start, under later text (AC3)", async () => {
    const text = { type: "text", text: "███", fontSize: 40, color: "#00ff00", x: 60, y: 30 };
    const file = await render("moving.html", { start: 0.5, params: { speed: 200 } }, [text]);
    expect(at(rgb(file, 4), 20, 45)[0]).toBeLessThan(15); // not there yet
    expect(at(rgb(file, 5), 20, 45)[0]).toBeGreaterThan(240); // its own zero
    const px = rgb(file, 8);
    expect(at(px, 80, 86)[0]).toBeGreaterThan(240); // 0.3 s in: from x = 60 to 100
    const green = Array.from({ length: 40 * 90 }, (_, i) => at(px, 60 + (i % 40), Math.floor(i / 40))) // on the bar
      .filter(([r, g, b]) => g! > 200 && r! < 90 && b! < 90).length;
    expect(green).toBeGreaterThan(100);
  });

  it("blurs a moving edge only when asked (AC8)", async () => {
    const greys = async (blur: number) => {
      const px = rgb(await render("moving.html", { blur, params: { speed: 300 } }), 1);
      return Array.from({ length: 100 }, (_, x) => at(px, x, 45)[0]!).filter((v) => v > 40 && v < 215).length;
    };
    const [sharp, soft] = [await greys(1), await greys(4)];
    expect(sharp).toBeLessThan(5);
    expect(soft).toBeGreaterThan(8);
  });

  it("keeps pure colours within 4 levels (AC12)", async () => {
    const file = await render("rgb.html", {});
    const tags = execFileSync("ffprobe", ["-v", "error", "-show_entries",
      "stream=color_range,color_space,color_primaries,color_transfer", "-of", "json", file]);
    expect(JSON.parse(tags.toString()).streams[0]).toEqual({
      color_range: "tv", color_space: "bt709", color_primaries: "bt709", color_transfer: "bt709",
    });
    const px = rgb(file, 5);
    [[20, [255, 0, 0]], [80, [0, 255, 0]], [140, [0, 0, 255]]].forEach(([x, want]) => {
      at(px, x as number, 45).forEach((v, i) => expect(Math.abs(v - (want as number[])[i]!)).toBeLessThanOrEqual(4));
    });
  });

  it("keeps two renders at once apart", async () => {
    const [slow, fast] = await Promise.all([
      render("moving.html", { params: { speed: 40 } }),
      render("moving.html", { params: { speed: 200 } }),
    ]);
    // At 0.5 s the 40 px bar starts at x = 20 in one video and x = 100 in the other.
    expect([at(rgb(slow, 5), 40, 45)[0]! > 200, at(rgb(slow, 5), 120, 45)[0]! > 200]).toEqual([true, false]);
    expect([at(rgb(fast, 5), 40, 45)[0]! > 200, at(rgb(fast, 5), 120, 45)[0]! > 200]).toEqual([false, true]);
  });

  it("names the scene file when Chrome is missing (AC7)", async () => {
    vi.stubEnv("CLAUDEVID_CHROME", "/nonexistent/chrome");
    try {
      await expect(render("moving.html", {})).rejects.toThrow(/moving\.html.*CLAUDEVID_CHROME/);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it.each([
    ["throws.html", /throws\.html.*boom/],
    ["missing.html", /\/scenes\/0\/layers\/0\/src: scene file not found/],
    ["link.html", /\/scenes\/0\/layers\/0\/src: scene file is outside/],
  ])("`claudevid render` exits 1 on %s and says why (AC2, AC7)", async (src, message) => {
    copyFileSync(fixture("throws.html"), join(dir, "throws.html"));
    if (src === "link.html") symlinkSync(fixture("moving.html"), join(dir, src));
    const spec = join(dir, `${src}.json`);
    writeFileSync(spec, JSON.stringify({
      version: 1, width: 160, height: 90, fps: 10,
      scenes: [{ id: "s", duration: 1, layers: [{ type: "scene", src, width: 160, height: 90 }] }],
    }));
    const printed: string[] = [];
    const spies = (["log", "error"] as const).map((k) =>
      vi.spyOn(console, k).mockImplementation((...line: unknown[]) => void printed.push(line.join(" "))));
    const argv = process.argv;
    process.argv = ["node", "claudevid", "render", spec, "--out", `${spec}.mp4`];
    try {
      vi.resetModules();
      await import("../src/cli.js");
      await vi.waitFor(() => expect(process.exitCode).toBe(1), 15_000);
      expect(printed.join("\n")).toMatch(message);
    } finally {
      process.argv = argv;
      process.exitCode = undefined;
      spies.forEach((spy) => spy.mockRestore());
    }
  }, 20_000);

  it("fails cleanly, leaving no FFmpeg or Chrome behind (AC7)", async () => {
    const children = () =>
      execFileSync("ps", ["-axo", "ppid=,command="]).toString().split("\n")
        .filter((l) => Number(l.trim().split(" ")[0]) === process.pid && /ffmpeg|Chrome/.test(l)).length;
    const before = children();
    await expect(render("throws.html", {})).rejects.toThrow(/throws\.html.*boom/);
    expect(children()).toBe(before);
  });
});
