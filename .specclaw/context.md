# Project Context

_Last updated: 2026-12-23 — 015-web-encode-profile_

## Architecture Overview

pnpm monorepo. `packages/core` parses a JSON video spec; layer packages register a schema and a painter;
`packages/cli` builds the timeline, draws frames on a canvas and pipes them to FFmpeg. A `scene` layer
(`packages/layer-scene`) is a local HTML page that headless Chrome draws and the renderer seeks frame by frame.

## Coding Style & Conventions

- Errors in a spec name the place with a JSON pointer, such as `/scenes/0/layers/0/src`.
- Browser code in `packages/layer-scene/lib` is plain JavaScript that scene pages import by name (`claudevid/motion`).

## Key Patterns

- A scene page exposes `window.scene = { duration, ready?, seek(t) }`. The picture depends only on `t` and `params`.
- The three example pages read their input through the shared `promptInput`, so `--style` can switch between them.
- Page errors go into one list; a render stops when the list is not empty.

## Technology Decisions

- three.js for the 3D and realistic kits, SVG for the cartoon kit, the installed Chrome for drawing.

## Constraints

- A scene page may load only files in its own folder and the bundled library. No network.
- `init` must never overwrite a file the user has.
- Speed tests in `renderer-canvas` and Chrome tests in `layer-scene` can fail on a heavily loaded machine; run them again alone.

## Recent Decisions

- 015: `render --profile web` (8 Mbps) beside the default `final` (18 Mbps). `PROFILE_TABLE` in `packages/encoder-ffmpeg` is the one list of profiles.
- 014: one `scene` layer for every animation style, instead of one layer type per style.
