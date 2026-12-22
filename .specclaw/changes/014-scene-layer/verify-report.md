# Verification Report: 014-scene-layer

**Verified:** 2026-12-22
**Model:** Claude Sonnet 5.6
**Verdict:** FAIL

The size cap forces FAIL, but it is **not the only reason**: AC7 also fails (the missing-Chrome error does not name the scene file).

## Acceptance Criteria

Paths are relative to `packages/`. "Probe" means a check run by the verifier in a scratch folder against the built CLI; it is not a repository test.

- ⚠️ **AC1 (partial):** valid layer accepted and URL `src`, `blur` 0/9, non-numeric cue rejected. `layer-scene/src/schema.ts:27`; `layer-scene/test/schema.test.ts:7` `"accepts params, cues and blur (AC1)"`, `:11` `"rejects %s (AC1)"`. The tests call `sceneLayerSchema.safeParse`, not `parseSpec`. Acceptance through `parseSpec` is exercised by `cli/test/scene-layer.live.test.ts`; no test rejects through `parseSpec`. Probe: `validate` rejected `blur: 9`, a text cue and an https `src`, each exit 1.
- ⚠️ **AC2 (partial):** `cli/src/scene-audio-paths.ts:102,138`; `cli/test/scene-audio-paths.test.ts:236` `"names the pointer for %s"` (missing, symlink outside). The test calls the resolver with a fake filesystem. No test runs `validate` or `render` with a scene layer. Probe: both commands, both cases, printed `/scenes/0/layers/0/src` and exited 1.
- ⚠️ **AC3 (partial):** `layer-scene/src/render.ts`; `cli/test/scene-layer.live.test.ts:36` `"moves without any animation, at its x/y, under later layers (AC3, AC4)"`. Proves x/y, time from a layer starting at 0, and drawing under a later layer. Not proved: local time for a layer with `start` > 0, and the later layer is a `rect`, not text. Probe: with `start: 0.5` and a text layer, frames 5 and 8 showed local times 0 and 0.3 with the text on top.
- ✅ **AC4:** `renderer-canvas/src/index.ts:216`; `cli/test/scene-layer.live.test.ts:36` (no `animation`, pixels differ between frames 0 and 5); `renderer-canvas/test/painters.test.ts:97` `"repaints a %s layer on every frame, without any animation"`.
- ✅ **AC5:** `layer-scene/src/browser.ts:175` onward (routing, WebSocket refusal, CSP, RTC removal); `layer-scene/test/browser.live.test.ts:57` `"reaches only its own folder (AC5)"` with `fixtures/scene/isolation.html` (host, `file://`, parent path, socket, peer, iframe), and `:16` `"fileUnder stays inside its root (AC5)"`.
- ✅ **AC6:** `layer-scene/test/browser.live.test.ts:31` `"gives identical frames in any order, and follows params (AC3, AC6)"` compares bytes with the order reversed.
- ❌ **AC7 (fail):**
  - Not met: a missing Chrome does not name the scene file. `layer-scene/src/browser.ts:134` (`launchChrome`) has no `src`, and `render.ts:39,113` passes the rejection through. Probe output: `scene layers need Google Chrome, and it did not start: ... Install Chrome, or set CLAUDEVID_CHROME ...`, exit 1. The test `browser.live.test.ts:107` `"names the fix when Chrome is missing (AC7)"` asserts only `/CLAUDEVID_CHROME/`.
  - Untested: "never defines `window.scene`". `fixtures/scene/never.html` throws `"bad start"` on load, so the 30 s timeout path has no test. Probe: a page with no `window.scene` failed after 36 s, named the file, exit 1.
  - Proved: a throwing `seek` names the file (`browser.live.test.ts:62` `"names the scene when %s fails (AC7)"`), and no FFmpeg or Chrome child remains after that failure (`cli/test/scene-layer.live.test.ts:74`). The leftover-process check covers only that case. No test asserts exit code 1.
- ✅ **AC8:** `layer-scene/src/render.ts` (`subFrameTime`, `frame`); `cli/test/scene-layer.live.test.ts:47` `"blurs a moving edge only when asked (AC8)"` (fewer than 5 grey pixels at blur 1, more than 8 at blur 4).
- ✅ **AC9:** `cli/src/commands/check-motion.ts`; `cli/test/check-motion.test.ts:40` in `"check-motion on real clips (AC9)"` (frozen clip exit 1, moving clip exit 0).
- ⚠️ **AC10 (partial):** `templates/scenes/attention-3d.{html,json}` (1920x1080, 60 fps, blur 2). No test renders at 1080p60, measures holds or times the render. `examples.live.test.ts:42` only shows that frames at 12 s and 12.5 s differ, at 640x360. The 66.5 s (2.8x) and 0.0 s frozen figures come from `evidence.md` and were not reproduced (full renders were out of scope). The machine is an M3 Pro.
- ⚠️ **AC11 (partial):** `templates/scenes/attention-3d.html` reads `params` and `cues`. No test changes tokens or cues, or checks Sinhala shaping; `examples.live.test.ts:66` `"%s refuses weights %j"` covers only invalid weights. Probe: a contact sheet with five Sinhala tokens, changed weights and cues moved by 1 s, without editing the page or kit, showed the new content with joined conjuncts.
- ⚠️ **AC12 (partial):** `cli/test/scene-layer.live.test.ts:57` `"keeps pure colours within 4 levels (AC12)"`. The 4-level bound is proved when decoding with a forced `bt709` matrix and TV range. The test does not read or assert the file's tags. Probe with `ffprobe` on a rendered file: `color_space=bt709`, `color_range=tv`, `color_primaries=unknown`, `color_transfer=unknown`, although `encoder-ffmpeg/src/argv.ts` passes all three.
- ⚠️ **AC13 (partial):** `scripts/build-dist-package.mjs` (copies `lib/` and `templates/`). No test. Probe: the existing `claudevid-0.1.0.tgz` installed into an empty folder and `preview --sheet` of the 3D example worked. That is not a full `render`; the full render rests on `evidence.md`.
- ⚠️ **AC14 (partial):** `templates/scenes/attention-{cartoon,realistic}.{html,json}`; `examples.live.test.ts:42` `"%s draws a moving picture that depends on time alone"` compares two instants only. No freeze check over the whole video. The 0.0 s frozen result rests on `evidence.md`.
- ⚠️ **AC15 (partial):** the text is present in `claude/prompts/video-director.md:55`, `claude/schemas/video-spec.schema.json` and `.claude/skills/video-generator/SKILL.md:77`. `claude/test/generated-assets.test.ts` proves the prompt and schema match their generators and the two schema copies are identical. No test asserts that any of them describes the scene layer, and `SKILL.md` prose is untested.

## Test Results

Run by the verifier at HEAD `1224862`, Node 24.11.1, one file at a time:

```
layer-scene      test/schema.test.ts                  9 passed
layer-scene      test/render.test.ts                  2 passed
layer-scene      test/browser.live.test.ts           22 passed
layer-scene      test/examples.live.test.ts          22 passed
cli              test/scene-layer.live.test.ts        5 passed
cli              test/check-motion.test.ts           14 passed
cli              test/scene-audio-paths.test.ts      13 passed
cli              test/render-pipeline.test.ts        15 passed
renderer-canvas  test/painters.test.ts                8 passed
claude           test/generated-assets.test.ts        4 passed
specclaw-verify size                                 exit 1: 3420 production lines, cap 400, no waiver
```

Not run by the verifier: full workspace build, lint and test, the `audio` package, the quality scan, the preset check, the review verdict and full video renders. `evidence.md` is the only source for those.

## Issues Found

1. **Size cap (blocking):** 3420 production lines against `origin/main`, cap 400, no `Size waiver:` line in `proposal.md`. `evidence.md` records 3341 "when first counted". **Fix:** split the change, or the owner records a waiver.
2. **AC7, missing Chrome (blocking):** the error does not name the scene file. **Fix:** in `layer-scene/src/render.ts`, wrap the launch failure with the layer's `src` (for example in a `SceneError`), and assert the file name in a test.
3. **AC7, no test for a page that never defines `window.scene`:** `never.html` only throws.
4. **Colour tags:** rendered files report primaries and transfer as `unknown`. Not checked whether this predates the change or depends on the encoder.
5. **Preset check:** `evidence.md` reports exit 1, with 113 violations against 112 on `main`. Not re-run.
6. **Open review minors** in `follow-ups.md`: `capture()` drops the recorded cause when `seek` rejects; unused imports in two examples.
7. **Spec edge cases without a direct test:** clamping past `scene.duration`, two scene layers at once in one video, `render --scale`.
