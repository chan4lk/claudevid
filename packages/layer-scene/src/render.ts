import { createCanvas, loadImage, type Canvas, type SKRSContext2D } from "@napi-rs/canvas";
import type { Browser } from "playwright-core";
import type { Timeline, TimelineLayer } from "@claudevid/core";
import { registerPainter } from "@claudevid/renderer-canvas";

import { launchChrome, openScenePage, SceneError, type ScenePage } from "./browser.js";
import type { SceneLayer } from "./schema.js";

const PAGES = 3;
const AHEAD = 6;

export function isSceneLayer(layer: unknown): layer is SceneLayer {
  return (layer as { type?: string }).type === "scene";
}

/** Seconds into the layer for sub-frame `index`, with `blur` sub-frames spread over half a frame. */
export function subFrameTime(index: number, blur: number, fps: number): number {
  return (Math.floor(index / blur) + ((index % blur) / blur) * 0.5) / fps;
}

/** One layer's frames, captured ahead of the painter on several pages. */
class SceneSource {
  private readonly blur: number;
  private readonly total: number;
  private readonly shots = new Map<number, Promise<Buffer>>();
  private readonly queues: Promise<unknown>[];
  private readonly pages: Promise<ScenePage>[];
  private readonly mix: Canvas;
  private oldest = 0;

  constructor(
    browser: Promise<Browser>,
    private readonly layer: SceneLayer,
    frames: number,
    private readonly fps: number,
  ) {
    this.blur = layer.blur ?? 1;
    this.total = frames * this.blur;
    this.pages = Array.from({ length: Math.min(PAGES, this.total) }, () =>
      browser.then(
        (b) => openScenePage(b, layer),
        (err: Error) => {
          throw new SceneError(layer.src, err.message);
        },
      ),
    );
    this.queues = this.pages.map((page) => page.catch(() => {}));
    this.mix = createCanvas(layer.width, layer.height);
  }

  private shot(index: number): Promise<Buffer> {
    let shot = this.shots.get(index);
    if (!shot) {
      const slot = index % this.pages.length;
      shot = this.queues[slot]!.then(async () => {
        const page = await this.pages[slot]!;
        // A jump ahead, as in a contact sheet, leaves read-ahead behind that nobody waits for.
        return index < this.oldest ? Buffer.alloc(0) : page.capture(subFrameTime(index, this.blur, this.fps));
      });
      this.queues[slot] = shot.catch(() => {});
      this.shots.set(index, shot);
    }
    return shot;
  }

  async frame(localFrame: number): Promise<Canvas> {
    const first = localFrame * this.blur;
    this.oldest = first;
    for (const index of this.shots.keys()) if (index < first) this.shots.delete(index);
    const last = Math.min(this.total, first + this.blur + AHEAD);
    for (let index = first; index < last; index++) this.shot(index);

    const ctx = this.mix.getContext("2d");
    for (let k = 0; k < this.blur; k++) {
      const image = await loadImage(await this.shot(first + k));
      ctx.globalAlpha = 1 / (k + 1);
      ctx.drawImage(image, 0, 0);
    }
    ctx.globalAlpha = 1;
    return this.mix;
  }

  async close(): Promise<void> {
    this.shots.clear();
    await Promise.allSettled(this.pages.map(async (page) => (await page).close()));
  }
}

export interface SceneLayers {
  dispose(): Promise<void>;
}

type LayerPainter = (frame: number, ctx: SKRSContext2D) => Promise<void>;

// Painters are registered once per process, so two renders at once share this one. Each finds its own
// state through its timeline's layer objects, so one timeline can be in only one render at a time.
const painters = new WeakMap<TimelineLayer, LayerPainter>();

registerPainter("scene", async (entry, layer, frame, ctx) => {
  const paint = painters.get(layer);
  if (!paint) throw new Error(`scene "${(entry as SceneLayer).src}": prepareSceneLayers was not called for this timeline`);
  await paint(frame, ctx);
});

/** Readies a timeline's scene layers for one render. Chrome starts at the first painted scene frame, so a
 * timeline without scene layers never needs it. Call `dispose` when the render ends, however it ends. */
export function prepareSceneLayers(timeline: Timeline, fps: number): SceneLayers {
  const sources = new Map<string, SceneSource>();
  let browser: Promise<Browser> | undefined;

  const paint = async (tl: TimelineLayer, frame: number, ctx: SKRSContext2D) => {
    // Layers behind the current frame are finished: free their pages.
    for (const [key, source] of sources) {
      const done = timeline.layers.find((l) => l.layerKey === key)!.endFrame <= frame;
      if (done) {
        sources.delete(key);
        await source.close();
      }
    }
    let source = sources.get(tl.layerKey);
    if (!source) {
      browser ??= launchChrome();
      source = new SceneSource(browser, tl.layer as unknown as SceneLayer, tl.endFrame - tl.startFrame, fps);
      sources.set(tl.layerKey, source);
    }
    ctx.drawImage(await source.frame(frame - tl.startFrame), 0, 0);
  };
  const layers = timeline.layers.filter((layer) => isSceneLayer(layer.layer));
  if (layers.some((layer) => painters.has(layer))) {
    throw new Error("this timeline is already being rendered: wait for that render, or compile the spec again");
  }
  for (const layer of layers) painters.set(layer, (frame, ctx) => paint(layer, frame, ctx));

  const teardown = async () => {
    for (const layer of layers) painters.delete(layer);
    sources.clear();
    await browser?.then((b) => b.close()).catch(() => {});
  };
  let disposing: Promise<void> | undefined; // runs once: a later render of this timeline may own the painters
  return { dispose: () => (disposing ??= teardown()) };
}
