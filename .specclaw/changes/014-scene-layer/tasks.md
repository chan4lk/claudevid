# Tasks: Scene layer (3D first)

**Change:** 014-scene-layer
**Created:** 2026-12-22
**Total Tasks:** 7

Each task commits only its own files, by exact path. Tests run with `npx pnpm@10`.

## Tasks

### Wave 1 — Engine

- [x] `T1` — Scene layer package, async painters, pipeline and path resolution (AC1–AC8, AC12)
  - Files: `packages/layer-scene`, `packages/cli/src/commands/preview.ts`, `packages/cli/src/index.ts`, `pnpm-lock.yaml`, `scripts/build-dist-package.mjs`, `packages/renderer-canvas/src/index.ts`, `packages/renderer-canvas/src/painters.ts`, `packages/cli/src/render-pipeline.ts`, `packages/cli/src/scene-audio-paths.ts`, `packages/cli/src/cli.ts`, `packages/cli/package.json`, `packages/cli/tsup.config.ts`
  - Kind: backend
  - Context: 58000

### Wave 2 — 3D first

- [x] `T2` — `claudevid/stage3d` kit and the parameterised attention example (AC10, AC11)
  - Files: `packages/layer-scene/lib/stage3d.js`, `templates/scenes/attention-3d.html`, `templates/scenes/attention-3d.json`
  - Depends: `T1`
  - Kind: frontend
  - Context: 58000
- [x] `T3` — `check-motion` command (AC9)
  - Files: `packages/cli/src/commands/check-motion.ts`, `packages/cli/test/check-motion.test.ts`, `packages/cli/src/cli.ts`
  - Depends: `T1`
  - Kind: backend
  - Context: 34000

### Wave 3 — Ship 3D

- [x] `T4` — Director prompt, schema, skill docs (AC15)
  - Files: `packages/claude`, `.claude/skills/video-generator`, `pnpm-lock.yaml`
  - Depends: `T2`
  - Kind: docs
  - Context: 40000
- [x] `T5` — Packaging: library files, dependencies, tarball smoke test (AC13)
  - Files: `scripts/build-dist-package.mjs`
  - Depends: `T2`, `T3`
  - Kind: config
  - Context: 34000

### Wave 4 — Other styles, as they are ready

- [x] `T6` — `cartoon` kit and example (AC14)
  - Files: `packages/layer-scene/lib/cartoon.js`, `templates/scenes/attention-cartoon.html`
  - Depends: `T1`
  - Kind: frontend
  - Context: 58000
- [x] `T7` — `realistic` kit and example (AC14)
  - Files: `packages/layer-scene/lib/realistic.js`, `templates/scenes/attention-realistic.html`
  - Depends: `T1`
  - Kind: frontend
  - Context: 58000

### Wave 5 — Choosing a style

- [x] `T8` — `--style` on `render` and `preview`, shared label names, `init` writes all three pages (AC16)
  - Files: `packages/cli/src/args.ts`, `packages/cli/src/scene-audio-paths.ts`, `packages/cli/src/commands/init.ts`, `packages/cli/src/commands/preview.ts`, `packages/cli/src/commands/render.ts`, `templates/scenes`
  - Depends: `T6`, `T7`
  - Kind: backend
  - Context: 30000
