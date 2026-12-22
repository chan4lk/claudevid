# Verification evidence for 014-scene-layer (HEAD cd81090, 2026-12-22)

- `npx pnpm@10 -r --if-present run build` exit 0; `lint` exit 0; `test` exit 0: 680 passed, 1 skipped
  (core 58, encoder-ffmpeg 34, motion 38, renderer-canvas 50, audio 122 + 1 skipped, bench 8, layer-captions 17,
  motion-preview 8, layer-code 140, layer-scene 55, claude 21, cli 129). The Chrome and FFmpeg tests ran; none was skipped.
- `specclaw-review verdict`: CLEAN, 6 rounds, final pass at cd81090, 0 blockers, 0 majors, 2 minors in `follow-ups.md`.
- `specclaw-quality-scan . --gate`: exit 0.
- `specclaw-preset-check .`: exit 1. `main` fails too, with 112 violations; this branch has 113 (one comment line added
  in `scripts/build-dist-package.mjs`).
- `specclaw-verify size`: exit 1, over the 400-line cap (3341 lines when first counted), no waiver recorded.
- Packaging: `claudevid-0.1.0.tgz` installed with `npm install` in an empty folder, examples copied from
  `node_modules/claudevid/templates/scenes`, each rendered with `npx claudevid render` at 1920x1080, 60 fps, 24 s:

  | Example | Layer blur | Wall time | `check-motion` (0.5 s holds, -60 dB) |
  |---|---|---|---|
  | attention-3d | 2 | 66.5 s (2.8x real time) | 0.0 s frozen |
  | attention-cartoon | 2 | 45.6 s | 0.0 s frozen |
  | attention-realistic | 1 (own shutter) | 157.6 s | 0.0 s frozen |

  No headless Chrome process was left afterwards.
- Sinhala: the 3D example with five Sinhala tokens, Sinhala labels, other weights and cues moved by 1 s rendered to a
  25 s MP4 with 0.0 s frozen (before the review fixes). Frames of it, and stills of the realistic and cartoon kits
  with Sinhala tokens, were looked at: conjuncts such as ශ්‍රී and ක්‍ර are joined and nothing overflows.
- Not done: nobody has watched the MP4s at full speed; checks were on sampled frames.
