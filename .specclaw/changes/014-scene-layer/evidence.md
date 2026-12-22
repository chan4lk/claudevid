# Verification evidence for 014-scene-layer (code HEAD 919455a, 2026-12-22)

- `npx pnpm@10 -r --if-present run build` exit 0; `lint` exit 0. Tests: 834 passed, 1 skipped (core 58, encoder-ffmpeg 34,
  motion 38, renderer-canvas 50, audio 122 + 1 skipped, bench 8, layer-captions 17, motion-preview 8, layer-code 140,
  layer-scene 165, claude 24, cli 170). The skipped test is a voice-model test in `audio`.
- The first full run had two failures while other renders kept the load average above 100: the frame-speed ceiling in
  `renderer-canvas` (also in 3 repeats) and a 15 s timeout in `layer-scene`. Both suites passed completely when run
  again at a load of about 12, with no code change.
- `specclaw-review verdict`: CLEAN, 17 rounds, final pass at 919455a, 0 blockers, 0 majors; open minors in `follow-ups.md`.
  Its fix proof reports `not proven`, because no `review.test_command` is configured.
- `specclaw-quality-scan . --gate`: exit 0.
- `specclaw-preset-check .`: exit 1, 114 violations; `main` fails too, with 113 (counted for the earlier pass).
- `specclaw-verify size`: exit 0, 3562 production lines against the 400-line cap, with the waiver in `proposal.md`.
- Package built from this code, `init` project, one spec rendered with `--style 3d`, `cartoon` and `realistic` at
  1920x1080, 60 fps, 1440 frames each: 0.0 s frozen, `check-motion` exit 0, tags tv, bt709, bt709, bt709. The machine
  was heavily loaded, so these wall times (171 s, 140 s, 276 s) are not speed measurements.

## Earlier pass (code at 28ca803): speed on a quiet machine, clean install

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
