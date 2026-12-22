# Verification evidence for 014-scene-layer (code HEAD 28ca803, 2026-12-22)

- `npx pnpm@10 -r --if-present run build` exit 0; `lint` exit 0; `test` exit 0: 728 passed, 1 skipped
  (core 58, encoder-ffmpeg 34, motion 38, renderer-canvas 50, audio 122 + 1 skipped, bench 8, layer-captions 17,
  motion-preview 8, layer-code 140, layer-scene 89, claude 24, cli 140). The Chrome and FFmpeg tests ran; the skipped
  test is a voice-model test in `audio`.
- `specclaw-review verdict`: CLEAN, 11 rounds, final pass at 28ca803, 0 blockers, 0 majors, 1 open minor in `follow-ups.md`.
- `specclaw-quality-scan . --gate`: exit 0.
- `specclaw-preset-check .`: exit 1. `main` fails too (112 violations when compared at cd81090, against 113 on this branch).
- `specclaw-verify size`: exit 1, 3454 production lines against the 400-line cap, no waiver recorded.
- Packaging: `claudevid-0.1.0.tgz` built at dbbe84f and installed with `npm install` in an empty folder, examples copied
  from `node_modules/claudevid/templates/scenes`, each rendered with `npx claudevid render` at 1920x1080, 60 fps:

  | Example | Layer blur | Wall time | `check-motion` (0.5 s holds, -60 dB) | ffprobe range, matrix, transfer, primaries |
  |---|---|---|---|---|
  | attention-3d, 24 s | 2 | 67.6 s (2.8x real time) | 0.0 s frozen, exit 0 | tv, bt709, bt709, bt709 |
  | attention-3d with Sinhala tokens, labels, other weights and cues, 25 s | 2 | 69.2 s | 0.0 s frozen, exit 0 | same |
  | attention-cartoon, 24 s | 2 | 48.4 s | 0.0 s frozen, exit 0 | same |
  | attention-realistic, 24 s | 1 (own shutter) | 157.9 s | 0.0 s frozen, exit 0 | same |

  No headless Chrome process was left afterwards. The package was rebuilt at 28ca803 (later commits changed only
  `check-motion` and how the realistic captions treat a `*`), installed clean again, made a contact sheet of each
  example, and its `check-motion` gave the same four results.
- Exit code 1 with a message naming the scene file, from the package built at 06da572: a throwing `seek`, a page
  without `window.scene`, a missing file, a missing Chrome.
- Not done: nobody has watched the MP4s at full speed; checks were on sampled frames.
