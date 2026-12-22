import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Browser, type CDPSession, type Page, type Route } from "playwright-core";

import type { SceneLayer } from "./schema.js";

// Never resolved: every request to it is answered from disk by `serve`, and every other request is aborted.
const ORIGIN = "https://scene.invalid";
const READY_TIMEOUT_MS = 30_000;
const SEEK_TIMEOUT_MS = 60_000;

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".hdr": "application/octet-stream",
  ".wasm": "application/wasm",
};

const CSP = [
  "default-src 'self' data: blob: 'unsafe-inline' 'wasm-unsafe-eval'",
  "frame-src 'none'",
  "object-src 'none'",
  "form-action 'none'",
].join("; ");

const IMPORT_MAP = JSON.stringify({
  imports: {
    "claudevid/motion": "/@claudevid/motion.js",
    "claudevid/stage3d": "/@claudevid/stage3d.js",
    "claudevid/cartoon": "/@claudevid/cartoon.js",
    "claudevid/realistic": "/@claudevid/realistic.js",
    three: "/@three/build/three.module.js",
    "three/addons/": "/@three/examples/jsm/",
  },
});

export class SceneError extends Error {
  constructor(src: string, reason: string) {
    super(`scene "${src}": ${reason}`);
    this.name = "SceneError";
  }
}

// `../lib` holds both beside this package's own dist and in the packed `claudevid` tarball;
// the second entry is the CLI bundle inside the workspace.
function libraryRoot(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const found = [join(here, "../lib"), join(here, "../../layer-scene/lib")].find((dir) =>
    existsSync(join(dir, "motion.js")),
  );
  if (!found) throw new Error(`claudevid scene library not found near ${here}`);
  return realpathSync(found);
}

function threeRoot(): string {
  return realpathSync(join(dirname(createRequire(import.meta.url).resolve("three")), ".."));
}

/** The real file for `pathname` under `root`, or null when it is missing, a folder, or outside `root`
 * once symlinks are followed. */
export function fileUnder(root: string, pathname: string): string | null {
  try {
    const real = realpathSync(join(root, pathname));
    const inside = relative(root, real);
    if (inside === "" || inside === ".." || inside.startsWith(`..${sep}`)) return null;
    return statSync(real).isFile() ? real : null;
  } catch {
    return null;
  }
}

function withImportMap(html: string): string {
  const tag = `<script type="importmap">${IMPORT_MAP}</script>`;
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html)?.[0] ?? "<!doctype html>";
  return doctype + tag + html.replace(/^\s*<!doctype[^>]*>/i, "");
}

/** Answers one page request from disk. Whatever it cannot answer goes to `refuse`, so a scene never
 * renders without a file it asked for. */
async function serve(
  route: Route,
  mounts: [prefix: string, root: string][],
  refuse: (reason: string) => void,
): Promise<void> {
  const address = route.request().url();
  try {
    await answer(route, new URL(address), mounts, refuse);
  } catch (err) {
    refuse(`could not load ${address}: ${firstLine(err)}`);
    await route.abort().catch(() => {}); // the page may already be closed
  }
}

async function answer(
  route: Route,
  url: URL,
  mounts: [prefix: string, root: string][],
  refuse: (reason: string) => void,
): Promise<void> {
  if (url.origin !== ORIGIN) {
    refuse(`blocked ${url.href}: scenes load only files from their own folder`);
    return route.abort("blockedbyclient");
  }
  if (url.pathname === "/favicon.ico") return route.fulfill({ status: 204 });
  const [prefix, root] = mounts.find(([p]) => url.pathname.startsWith(p))!;
  const file = fileUnder(root, decodeURIComponent(url.pathname.slice(prefix.length)));
  if (!file) {
    refuse(`file not found in the scene's folder: ${url.pathname}`);
    return route.fulfill({ status: 404, body: "not found" });
  }
  const type = MIME[extname(file).toLowerCase()] ?? "application/octet-stream";
  const raw = readFileSync(file);
  const body = type.startsWith("text/html") ? withImportMap(raw.toString("utf8")) : raw;
  return route.fulfill({ status: 200, body, headers: { "content-type": type, "content-security-policy": CSP } });
}

export async function launchChrome(): Promise<Browser> {
  const executablePath = process.env.CLAUDEVID_CHROME;
  try {
    return await chromium.launch({
      ...(executablePath ? { executablePath } : { channel: "chrome" }),
      chromiumSandbox: true,
      args: [
        ...(process.platform === "darwin" ? ["--use-angle=metal"] : []),
        "--ignore-gpu-blocklist",
        "--hide-scrollbars",
        "--force-color-profile=srgb",
      ],
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message.split("\n")[0] : String(err);
    throw new Error(
      `scene layers need Google Chrome, and it did not start: ${reason}. ` +
        "Install Chrome, or set CLAUDEVID_CHROME to a Chrome or Chromium executable.",
    );
  }
}

export interface ScenePage {
  readonly duration: number;
  capture(seconds: number): Promise<Buffer>;
  close(): Promise<void>;
}

function withTimeout<T>(work: Promise<T>, ms: number, onTimeout: () => Error): Promise<T> {
  let timer: NodeJS.Timeout;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(onTimeout()), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

function firstLine(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  return text.replace(/^page\.evaluate: /, "").split("\n")[0]!;
}

export async function openScenePage(
  browser: Browser,
  layer: SceneLayer,
  readyTimeoutMs = READY_TIMEOUT_MS,
): Promise<ScenePage> {
  let entry: string;
  try {
    entry = realpathSync(layer.src);
  } catch {
    throw new SceneError(layer.src, "file not found");
  }
  const root = dirname(entry);
  const context = await browser.newContext({
    viewport: { width: layer.width, height: layer.height },
    deviceScaleFactor: 1,
    serviceWorkers: "block",
  });
  try {
    const mounts: [string, string][] = [
      ["/@claudevid/", libraryRoot()],
      ["/@three/", threeRoot()],
      ["/", root],
    ];
    const problems: string[] = []; // any entry stops the render; ours go first, as they say more than Chrome's console
    await context.route("**/*", (route) => serve(route, mounts, (reason) => problems.unshift(reason)));
    await context.routeWebSocket(/.*/, async (ws) => {
      problems.unshift(`blocked ${ws.url()}: scenes cannot open connections`);
      await ws.close();
    });
    await context.addInitScript((input) => {
      const page = globalThis as unknown as Record<string, unknown>;
      page.sceneInput = input;
      // Peer connections bypass request routing, and no CSP directive that Chrome supports covers them.
      delete page.RTCPeerConnection;
      delete page.webkitRTCPeerConnection;
      // Playwright's own polling evaluates strings, which the page's CSP refuses.
      let scene: unknown;
      page.sceneDefined = new Promise((resolve) => {
        Object.defineProperty(globalThis, "scene", {
          configurable: true,
          get: () => scene,
          set: (value) => {
            scene = value;
            resolve(value);
          },
        });
      });
    }, { params: layer.params ?? {}, cues: layer.cues ?? {} });

    const page: Page = await context.newPage();
    let failStart: (err: Error) => void;
    const startFailure = new Promise<never>((_, reject) => (failStart = reject));
    startFailure.catch(() => {});
    page.on("pageerror", (err) => {
      problems.push(err.message);
      failStart(err);
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") problems.push(msg.text()); // Three.js reports a broken shader only here
    });
    // The page's CSP stops most outside requests before they reach `serve`.
    page.on("requestfailed", (request) => {
      if (request.failure()?.errorText === "csp") problems.unshift(`blocked ${request.url()} by the scene's security policy`);
    });
    const checkPage = () => {
      if (problems.length === 0) return;
      throw new SceneError(layer.src, problems.find(Boolean) ?? "the page reported an error without a message");
    };
    try {
      await page.goto(`${ORIGIN}/${encodeURIComponent(relative(root, entry))}`);
    } catch (err) {
      checkPage();
      throw new SceneError(layer.src, `page did not load: ${firstLine(err)}`);
    }
    let duration: number;
    try {
      const started = page.evaluate(async () => {
        const { sceneDefined } = globalThis as unknown as {
          sceneDefined: Promise<{ duration: number; ready?: unknown }>;
        };
        const scene = await sceneDefined;
        await scene.ready;
        await (globalThis as unknown as { document: { fonts: { ready: Promise<unknown> } } }).document.fonts.ready;
        return scene.duration;
      });
      started.catch(() => {});
      duration = await withTimeout(
        Promise.race([started, startFailure]),
        readyTimeoutMs,
        () => new Error(`no window.scene, or its ready promise did not settle, within ${readyTimeoutMs / 1000} s`),
      );
    } catch (err) {
      checkPage();
      throw new SceneError(layer.src, `window.scene never became ready (${firstLine(err)})`);
    }
    checkPage();
    if (!(duration > 0)) throw new SceneError(layer.src, "window.scene.duration must be a positive number of seconds");

    const cdp: CDPSession = await context.newCDPSession(page);
    return {
      duration,
      async capture(seconds) {
        const t = Math.min(seconds, duration);
        const work = (async () => {
          await page.evaluate(async (at) => {
            await (globalThis as unknown as { scene: { seek(t: number): unknown } }).scene.seek(at);
          }, t);
          const shot = await cdp.send("Page.captureScreenshot", {
            format: "jpeg",
            quality: 95,
            optimizeForSpeed: true,
          });
          return Buffer.from(shot.data, "base64");
        })();
        let shot: Buffer;
        try {
          shot = await withTimeout(work, SEEK_TIMEOUT_MS, () => new Error("no frame within 60 s"));
        } catch (err) {
          checkPage();
          throw new SceneError(layer.src, `seek(${t.toFixed(3)}) failed: ${firstLine(err)}`);
        }
        checkPage(); // errors `seek` did not wait for: timers, promises, late files
        return shot;
      },
      close: () => context.close(),
    };
  } catch (err) {
    await context.close();
    throw err;
  }
}
