# Verification Report: 014-scene-layer

**Verified:** 2026-12-22 (second pass, HEAD 5b15a19, code at 28ca803)
**Model:** Claude Sonnet 5.6
**Verdict:** FAIL

The size cap (3454 production lines, cap 400, no waiver) is now the **only reason** for FAIL: no criterion fails outright. Six are only partly proved by automated tests.

## Acceptance Criteria

Paths are relative to `packages/`. "Probe" is a check run by the verifier in a scratch folder with the installed tarball or built CLI; it is not a repository test.

- ✅ **AC1:** `layer-scene/src/schema.ts:27`; `layer-scene/test/schema.test.ts` `"accepts params, cues and blur (AC1)"`, `"rejects %s (AC1)"`, both now through `parseSpec` (URL `src`, blur 0 and 9, text and negative cue).
- ⚠️ **AC2 (partial):** `cli/src/scene-audio-paths.ts:102,138`; `cli/test/validate.test.ts` `"runValidate with a scene layer on a real disk (AC2)"` proves `validate` for a missing file and an escaping symlink. No test runs `render` with a bad scene `src`; `render.ts` calls the same resolver, and `render.test.ts:223` covers its diagnostics only for audio with a stub. Probe: `render` on a missing file printed `/scenes/0/layers/0/src`, exit 1 (symlink case probed in the first pass).
- ⚠️ **AC3 (partial):** `cli/test/scene-layer.live.test.ts` `"counts the page's time from the layer's start, under later text (AC3)"` proves local time with `start: 0.5`; `"moves without any animation, at its x/y, under later layers"` proves x/y and drawing under a later rect. The **text** in the new test does not overlap the scene layer: probe of the same spec found the green glyphs at x 60-145, y 100-143, while the scene covers y 0-89 (0 pixels inside). Its `green > 100` assertion proves only that text was drawn. Probe in the first pass showed overlapping text on top. **Fix:** move the text up (for example `y: 30`) and count green pixels inside the layer.
- ✅ **AC4:** `renderer-canvas/src/index.ts:216`; `cli/test/scene-layer.live.test.ts` (AC3, AC4 test, no `animation`); `renderer-canvas/test/painters.test.ts:97`.
- ✅ **AC5:** `layer-scene/src/browser.ts`; `layer-scene/test/browser.live.test.ts` `"reaches only its own folder (AC5)"`, `"fileUnder stays inside its root (AC5)"`.
- ✅ **AC6:** `browser.live.test.ts` `"gives identical frames in any order, and follows params (AC3, AC6)"`.
- ⚠️ **AC7 (partial):** behaviour is now met. Messages naming the scene file are tested for a throwing `seek` (`browser.live.test.ts` `"names the scene when %s fails"`), a page with no `window.scene` or a never-settling `ready` (`"gives up on %s and names it (AC7)"`, with a 500 ms timeout in place of 30 s) and a missing Chrome (`scene-layer.live.test.ts` `"names the scene file when Chrome is missing (AC7)"`; `layer-scene/src/render.ts`). Not asserted by any test: CLI exit code 1, and no leftover FFmpeg or Chrome for any case except `throws.html` (`"fails cleanly, leaving no FFmpeg or Chrome behind"`). Exit 1 rests on `evidence.md`; probe confirmed exit 1 with the file named for throwing `seek`, no `window.scene`, missing file and missing Chrome.
- ✅ **AC8:** `scene-layer.live.test.ts` `"blurs a moving edge only when asked (AC8)"`.
- ✅ **AC9:** `cli/src/commands/check-motion.ts`; `cli/test/check-motion.test.ts` `"check-motion on real clips (AC9)"` (frozen exit 1, moving exit 0; also longer audio, late picture start and three kinds of damaged file).
- ⚠️ **AC10 (partial):** rests on a measurement in `evidence.md`, not on a test: 1080p60, `blur: 2`, 67.6 s for 24 s (2.8x), 0.0 s frozen. Not reproduced (no full renders). No automated test covers holds or speed.
- ⚠️ **AC11 (partial):** `examples.live.test.ts` `"%s follows its tokens, weights and cues (AC11)"` proves that each of the three changes alters the frame at 12 s with the kit untouched. It does not check that the right words, weights or timings appear, nor Sinhala conjuncts: any different picture passes. Conjuncts rest on visual inspection (`evidence.md`; the verifier's first-pass contact sheet showed them joined).
- ✅ **AC12:** `scene-layer.live.test.ts` `"keeps pure colours within 4 levels (AC12)"` now asserts the tags (tv, bt709 matrix, primaries, transfer) and decodes with that matrix; `encoder-ffmpeg/src/argv.ts`, `encoder-ffmpeg/test/argv.test.ts`. The argv change affects every render, not only scene layers.
- ⚠️ **AC13 (partial):** no automated test. The full render from the installed tarball rests on `evidence.md`. Probe: the current tarball installed into an empty folder, its `lib/` and `templates/` are identical to the repository, and `preview --sheet` of the 3D example worked.
- ⚠️ **AC14 (partial):** rests on a measurement in `evidence.md` (cartoon and realistic 0.0 s frozen). `examples.live.test.ts` `"draws a moving picture that depends on time alone"` compares two instants only.
- ✅ **AC15:** `claude/test/generated-assets.test.ts` `"the scene layer is described (014 AC15)"` checks the prompt, schema and skill for the layer's key terms, beside the drift checks. It is a keyword check, not a check of the prose.

## Test Results

Run by the verifier, one file at a time, Node 24.11.1:

```
layer-scene      test/schema.test.ts                  9 passed
layer-scene      test/render.test.ts                  2 passed
layer-scene      test/browser.live.test.ts           28 passed
layer-scene      test/examples.live.test.ts          50 passed
cli              test/scene-layer.live.test.ts        7 passed
cli              test/check-motion.test.ts           20 passed
cli              test/validate.test.ts               12 passed
cli              test/render.test.ts                 15 passed
cli              test/scene-audio-paths.test.ts      13 passed
cli              test/render-pipeline.test.ts        15 passed
renderer-canvas  test/painters.test.ts                8 passed
encoder-ffmpeg   test/argv.test.ts                    4 passed
claude           test/generated-assets.test.ts        7 passed
specclaw-verify size                                 exit 1: 3454 production lines, cap 400, no waiver
```

Not re-run: workspace build, lint and full test (728 passed, 1 skipped per `evidence.md`), quality scan, preset check, review verdict, full video renders.

## Issues Found

1. **Size cap (blocking):** split the change, or the owner adds a `Size waiver:` line to `proposal.md`.
2. **New: the AC3 "under later text" test does not overlap the text with the scene** (see AC3).
3. **Open review minor (round 11), confirmed by reading the diff and `follow-ups.md`, not reproduced:** an error raised after a page's last capture is collected but never reported, although `SKILL.md` says an error in the page stops the render.
4. **AC7 test gaps:** exit code and leftover processes (see AC7).
5. **Preset check:** `evidence.md` reports exit 1; `main` also fails. Its violation counts were taken at `cd81090`, not at the current code.

## Changes After This Report

Written by the builder, not the independent verifier. Three tests in `cli/test/scene-layer.live.test.ts` were added or
changed after the checks above, and no product code:

- **AC3:** the text in "counts the page's time from the layer's start, under later text" now overlaps the scene, and the
  test counts green pixels on the moving bar itself.
- **AC2, AC7:** "`claudevid render` exits 1 on %s and says why" runs the real command on a throwing page, a missing file
  and a symlink that leads outside the spec's folder.
- **Preset-check counts** in `evidence.md` were taken again: 113 on `main`, 114 on this branch.

The `cli` package's tests pass afterwards (143). AC10, AC13 and AC14 still rest on the measurements in `evidence.md`.
