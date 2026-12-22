// resolveSceneAudioPaths() — spec.md FR6-FR8/AC6, design.md's "spec → filesystem" boundary (the
// second row of the "Three boundaries, three guards" table). `@claudevid/core`'s `parseSpec` only
// checks that `scene.audio.src` is a plain path (FR2); it never touches the filesystem (NFR3 —
// parseSpec stays pure, shared with the Claude repair loop). This module is the CLI-layer guard
// that turns that path into a real, resolved, contained file before anything downstream (the
// decoder, `render-pipeline.ts`'s Step A) trusts it: resolve `src` against the spec's own
// directory (or take it as given if absolute), follow symlinks with `realpathFn` (so a symlink
// pointing outside the allowed root cannot be used to escape it — design.md D3, edge case 5), and
// require the resolved real path to be an existing regular file contained under
// `realpath(audioRoot ?? specDir)`.
//
// Every fs touch is injectable (`statFn`/`realpathFn`, defaulting to the real `node:fs`
// functions) so this stays testable with fakes — no real disk I/O required — mirroring
// `config.ts`'s `loadConfig`/`decode.ts`'s `decodeAudioFile` injection style used elsewhere in
// this workspace.

import { realpathSync, statSync } from "node:fs";
import { isAbsolute, resolve as resolvePath, sep } from "node:path";

import type { Diagnostic, Layer, ParseResult, Scene, VideoSpec } from "@claudevid/core";
import { isSceneLayer, type SceneLayer } from "@claudevid/layer-scene";

import { SCENE_STYLES, type SceneStyle } from "./args.js";

/** Minimal shape this module needs from `fs.statSync` — real `fs.Stats` satisfies it structurally. */
export type StatFn = (path: string) => { isFile(): boolean };
/** Minimal shape this module needs from `fs.realpathSync` — throws (e.g. `ENOENT`) when `path`
 * does not exist. */
export type RealpathFn = (path: string) => string;

export interface ResolveSceneAudioPathsOptions {
  /** Directory a relative `scene.audio.src` is resolved against — the spec file's own directory
   * (spec.md FR6/FR7). */
  specDir: string;
  /** Extra allowed root a resolved `src` may live under, in addition to `specDir` (spec.md FR8).
   * When given, it — not `specDir` — is the only allowed root (spec.md edge case 6). */
  audioRoot?: string;
  /** `--style`: swaps every scene page named `<name>-<style>.html` for its version in this style. */
  style?: SceneStyle;
  /** Defaults to the real `fs.statSync`. Injected by tests to avoid touching real disk. */
  statFn?: StatFn;
  /** Defaults to the real `fs.realpathSync`. Injected by tests to avoid touching real disk. */
  realpathFn?: RealpathFn;
}

/** `resolveSceneAudioPaths`'s result shares `parseSpec`'s `{ ok, spec | diagnostics }` shape
 * (`@claudevid/core`'s `ParseResult`) so callers print both kinds of failure the same way
 * (spec.md FR7: "Diagnostics are printed in the same ... shape as parse diagnostics"). */
export type ResolveSceneAudioPathsResult = ParseResult;

function isContained(realPath: string, root: string): boolean {
  // Trailing-separator containment: `/deck/audio-evil` must not read as inside `/deck/audio`
  // (spec.md FR6, AC6). `root` itself (no trailing separator needed) is also allowed.
  const rootWithSep = root.endsWith(sep) ? root : root + sep;
  return realPath === root || realPath.startsWith(rootWithSep);
}

function resolveOnePath(
  kind: "audio" | "scene",
  src: string,
  pointer: string,
  rootDisplay: string,
  rootReal: string,
  statFn: StatFn,
  realpathFn: RealpathFn,
  specDir: string,
): { ok: true; src: string } | { ok: false; diagnostic: Diagnostic } {
  const suggestion =
    `move the file under ${rootDisplay}` + (kind === "audio" ? " or pass --audio-root <dir>" : "");

  const candidatePath = isAbsolute(src) ? src : resolvePath(specDir, src);

  let realPath: string;
  try {
    realPath = realpathFn(candidatePath);
  } catch {
    return {
      ok: false,
      diagnostic: { path: pointer, message: `${kind} file not found: "${candidatePath}"`, suggestion },
    };
  }

  if (!statFn(realPath).isFile()) {
    return {
      ok: false,
      diagnostic: { path: pointer, message: `${kind} file is not a regular file: "${realPath}"`, suggestion },
    };
  }

  if (!isContained(realPath, rootReal)) {
    return {
      ok: false,
      diagnostic: {
        path: pointer,
        message: `${kind} file is outside the allowed root (${rootDisplay}): "${realPath}"`,
        suggestion,
      },
    };
  }

  return { ok: true, src: realPath };
}

const STYLED_PAGE = new RegExp(`-(${SCENE_STYLES.join("|")})(\\.html?)$`);

function restyle(layer: SceneLayer, style: SceneStyle): SceneLayer {
  if (STYLED_PAGE.exec(layer.src)?.[1] === style) return layer;
  // The realistic kit averages its own shutter: more sub-frames would only cost time.
  return { ...layer, src: layer.src.replace(STYLED_PAGE, `-${style}$2`), blur: style === "realistic" ? 1 : 2 };
}

/** Resolves the `src` of every `scene` layer, groups included, against the spec's own directory.
 * `--audio-root` does not apply: scene pages are code, not recordings. */
function resolveSceneLayerPaths(
  layers: Layer[],
  pointer: string,
  resolve: (layer: SceneLayer, pointer: string) => SceneLayer,
): Layer[] {
  return layers.map((layer, index) => {
    const at = `${pointer}/${index}`;
    if (layer.type === "group") {
      return { ...layer, children: resolveSceneLayerPaths(layer.children, `${at}/children`, resolve) };
    }
    const candidate: unknown = layer;
    if (!isSceneLayer(candidate)) return layer;
    return resolve(candidate, `${at}/src`) as unknown as Layer;
  });
}

/**
 * Resolves every scene's `audio.src` (spec.md FR6) to an existing, contained, absolute real
 * path. Returns `{ ok: true, spec }` with a **new** `VideoSpec` whose `audio.src` values are the
 * resolved real paths — the input `spec` is never mutated (AC6) — or `{ ok: false, diagnostics }`
 * with one diagnostic per failing scene, so a spec with several bad audio paths is reported in
 * one pass rather than one failure at a time.
 *
 * A spec with no `audio` scenes passes through unchanged but still as a new top-level object
 * (spec.md FR7).
 */
export function resolveSceneAudioPaths(
  spec: VideoSpec,
  opts: ResolveSceneAudioPathsOptions,
): ResolveSceneAudioPathsResult {
  const statFn = opts.statFn ?? ((path: string) => statSync(path));
  const realpathFn = opts.realpathFn ?? ((path: string) => realpathSync(path));
  const rootDisplay = opts.audioRoot ?? opts.specDir;
  const rootReal = realpathFn(rootDisplay);

  const diagnostics: Diagnostic[] = [];
  let styled = false;
  const resolveLayerSrc = (original: SceneLayer, pointer: string): SceneLayer => {
    const canRestyle = opts.style !== undefined && STYLED_PAGE.test(original.src);
    styled ||= canRestyle;
    const layer = canRestyle ? restyle(original, opts.style!) : original;
    const specReal = realpathFn(opts.specDir);
    const result = resolveOnePath("scene", layer.src, pointer, opts.specDir, specReal, statFn, realpathFn, opts.specDir);
    if (result.ok) return { ...layer, src: result.src };
    diagnostics.push(result.diagnostic);
    return layer;
  };
  const scenes: Scene[] = spec.scenes.map((original, index) => {
    const layers = resolveSceneLayerPaths(original.layers, `/scenes/${index}/layers`, resolveLayerSrc);
    const scene = { ...original, layers };
    if (!scene.audio) return scene;

    const pointer = `/scenes/${index}/audio/src`;
    const { src } = scene.audio;
    const result = resolveOnePath("audio", src, pointer, rootDisplay, rootReal, statFn, realpathFn, opts.specDir);
    if (!result.ok) {
      diagnostics.push(result.diagnostic);
      return scene;
    }

    return { ...scene, audio: { ...scene.audio, src: result.src } };
  });

  if (opts.style && !styled) {
    diagnostics.push({
      path: "/scenes",
      message: `--style ${opts.style} changes nothing: no scene page is named like "<name>-${opts.style}.html"`,
      suggestion: `name the pages of one scene ${SCENE_STYLES.map((name) => `"<name>-${name}.html"`).join(", ")}`,
    });
  }

  if (diagnostics.length > 0) {
    return { ok: false, diagnostics };
  }

  return { ok: true, spec: { ...spec, scenes } };
}
