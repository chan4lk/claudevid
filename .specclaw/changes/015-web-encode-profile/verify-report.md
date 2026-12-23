# Verify Report: 015-web-encode-profile

**Verdict:** PASS
**HEAD:** c4dbeb2
**Date:** 2026-12-23

## Acceptance Criteria

- AC-1: pass — `encoder-ffmpeg/test/profiles.test.ts` "resolveProfile — web profile": 8000 kbps.
- AC-2: pass — `cli/test/render.test.ts` "passes the chosen profile to the pipeline"; the default argv gives `final`.
- AC-3: pass — `cli/test/render.test.ts` rejects `preview`, an unknown name, an empty and a missing value with `ArgError`.
- AC-4: pass — the cartoon example (1080p60, 24 s) is 24.3 MB with `web` and 54.6 MB with `final`. SSIM between the two: 0.994.
- AC-5: pass — every relative link in `README.md` resolves; four GIFs and four MP4s are in `docs/samples/`.

## Commands

| Command | Exit | Result |
|---|---|---|
| `pnpm -r run build`, `pnpm -r run lint` | 0 | |
| unit tests of every package | 0 | all pass. `renderer-canvas` `perf.test.ts` failed once (57 ms, limit 35) while lint and an upload ran beside it, and passed alone |
| `specclaw-verify size` | 0 | under the 400-line cap |
| `pnpm run package`, install of the tarball, `render --profile web` with it | 0 | |

Review: CLEAN — 2 rounds, final pass c4dbeb2592, models sonnet/opus; last round 0/0/1 b/M/m

Not checked: how the README looks on GitHub; the profile on `libx264` was measured only outside claudevid.
