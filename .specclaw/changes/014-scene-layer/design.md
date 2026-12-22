# Design: Scene layer (3D first)

## Architecture

```
spec.json ── parseSpec ── resolve paths (cli) ── compileTimeline ── runRenderPipeline
                                                                       │ scene layers?
                                            createSceneRenderer (packages/layer-scene)
                                              Chrome via playwright-core, N pages per layer
                                              routes: page folder · bundled lib · three
                                                                       │ bitmap per frame, rendered ahead
                                            painter "scene" ── renderer-canvas ── encoder ── mux
```

## Key decisions

- **D1 Headless Chrome, not a native 3D engine.** One backend covers SVG, canvas and WebGL, and it shapes Sinhala
  correctly. Blender did not (research test, conjuncts split).
- **D2 Request interception, not a local server.** Files are fulfilled through Playwright routing on a made-up origin,
  so no port opens and anything not allow-listed is aborted. A CSP header and blocked service workers back it up.
- **D3 The page's own folder is its root**, resolved by real path. Stricter than the spec folder and needs no new option.
- **D4 Painters may be async.** `PainterFn` returns `void | Promise<void>` and the renderer awaits it. A layer drawn by a
  registered painter counts as changing every frame, so the hold-frame shortcut skips it. This also fixes captions and
  code animation that would hold in a scene with no animated layer.
- **D5 Path resolution extends `resolveSceneAudioPaths`**, which every command already calls, so no caller changes.
- **D6 Frames travel as JPEG, quality 95**, decoded by the canvas library. Scenes are opaque in v1.
- **D7 The kit is plain ES modules shipped as source.** Scene authors read and extend it without a build step.
- **D8 `check-motion` uses FFmpeg `freezedetect`** at -60 dB, the measure used for the audit.

## File map

- New `packages/layer-scene/` (`src/{schema,browser,render,index}.ts`, `lib/{motion,stage3d}.js`, tests)
- `packages/renderer-canvas/src/{index,painters}.ts`
- `packages/cli/src/{cli,index,render-pipeline,scene-audio-paths}.ts`, `commands/{validate,check-motion}.ts`, `tsup.config.ts`
- `packages/claude` prompt and generated schema; `.claude/skills/video-generator`
- `scripts/build-dist-package.mjs`; `templates/scenes/`

## Risks

- **Chrome missing or updated:** clear error naming the fix; only scene specs are affected.
- **Memory:** 3 pages by default, bounded look-ahead; pages close when their layer ends.
- **Scene code is untrusted when Claude generates it:** NFR1 isolation, Chrome's sandbox left on.
- **Size:** larger than the 400-line PR cap. Needs a waiver or a split, to be decided by the operator before the PR.

## Grounding sources

- `.specclaw/learnings.md` L1 (use `npx pnpm@10`), L3 (stage only own files by exact path)
- `packages/renderer-canvas/src/painters.ts`: "the registered closure captures whatever internal lookup it needs itself"
