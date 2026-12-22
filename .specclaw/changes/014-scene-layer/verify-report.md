# Verification Report: 014-scene-layer

**Verified:** 2026-12-22 (third pass, HEAD 547f5fb)
**Model:** Claude Sonnet 5.6
**Verdict:** PASS

No criterion fails. AC10 is only partly proved: its speed limit (NFR3) was not re-timed at HEAD.

## Acceptance Criteria

Paths are relative to `packages/`. "Probe" is a check run by the verifier in a scratch folder with the packaged build; it is not a repository test.

- ✅ **AC1:** `layer-scene/test/schema.test.ts` `"accepts params, cues and blur (AC1)"`, `"rejects %s (AC1)"`, through `parseSpec` (URL `src`, blur 0 and 9, text and negative cue).
- ✅ **AC2:** `cli/test/validate.test.ts` `"runValidate with a scene layer on a real disk (AC2)"`; `cli/test/scene-layer.live.test.ts` "`claudevid render` exits 1 on %s and says why" runs the real command on a missing file and an escaping symlink and asserts the pointer.
- ✅ **AC3:** `scene-layer.live.test.ts` `"counts the page's time from the layer's start, under later text (AC3)"` (text now overlaps the bar; green pixels counted on it) and `"moves without any animation, at its x/y, under later layers"`.
- ✅ **AC4:** the same x/y test, with no `animation` on any layer; `renderer-canvas/test/painters.test.ts`.
- ✅ **AC5:** `layer-scene/test/browser.live.test.ts` `"reaches only its own folder (AC5)"`, `"fileUnder stays inside its root (AC5)"`.
- ✅ **AC6:** `browser.live.test.ts` `"gives identical frames in any order, and follows params (AC3, AC6)"`.
- ✅ **AC7:** tests: messages for a throwing `seek`, no `window.scene`, never-settling `ready` (`browser.live.test.ts`), missing Chrome (`scene-layer.live.test.ts` `"names the scene file when Chrome is missing (AC7)"`); CLI exit 1 and no leftover process for the throwing page only. Probe: `render` on a throwing page, a page without `window.scene` and a missing Chrome each exited 1 naming the scene file; afterwards no process referred to the probe's `TMPDIR` or output files. So exit code and cleanup for the last two rest on the probe, not on a test.
- ✅ **AC8:** `scene-layer.live.test.ts` `"blurs a moving edge only when asked (AC8)"`.
- ✅ **AC9:** `cli/test/check-motion.test.ts` `"check-motion on real clips (AC9)"`.
- ⚠️ **AC10 (partial):** measured on the fresh packaged render `3d.mp4`: 1920x1080, 60 fps, 24 s, 1440 frames, `check-motion --min-hold 0.5` 0.0 s frozen, exit 0. **Speed was not re-measured fairly.** `evidence.md` records 67.6 s (2.8x real time, limit 5x) for the package built at dbbe84f; that is a record, not a re-measurement. The file times of today's `3d.mp4` show about 158 s (6.6x), with load averages above 100 on 11 cores for at least part of the session, and the verifier's own accidental render may have overlapped (issue 1). That figure neither proves nor disproves NFR3. No test covers speed. **To close:** time the 3D example once on an idle machine.
- ✅ **AC11:** `examples.live.test.ts` `"%s follows its tokens, weights and cues (AC11)"` proves each change alters the picture with the kit untouched; it does not read the words. Probe: contact sheets of all three styles at HEAD with Sinhala tokens (including ශ්‍රී) and Sinhala labels showed the new words with joined conjuncts. Weights and cues rest on the test.
- ✅ **AC12:** `scene-layer.live.test.ts` `"keeps pure colours within 4 levels (AC12)"`.
- ✅ **AC13:** measurement: `cv-render` installs `claudevid-0.1.0.tgz`; its `cli.js`, `lib/` and `templates/` are identical to the repository build, and its renders produced the 3D example above. The verifier did not pack or install the tarball itself. No test.
- ✅ **AC14:** `check-motion --min-hold 0.5` on the fresh `cartoon.mp4` and `realistic.mp4`: 0.0 s frozen, exit 0; both 1920x1080, 60 fps, 24 s, tv/bt709.
- ✅ **AC15:** `claude/test/generated-assets.test.ts` `"the scene layer is described (014 AC15)"` (a keyword check, not a check of the prose).
- ✅ **AC16:**
  - Swap for `render` and `preview`: `cli/test/scene-style.test.ts` covers all nine from/to pairs, groups, untouched pages, missing version, no styled page and unknown names. It tests the shared resolver and `findStyle`, not that `render` or `preview` pass the style through. Probe: `preview --sheet --style` drew all three styles from one spec; `render` and `preview` with `--style 2d` or no value exited 1; no styled page and missing version exited 1 with a message. The three `ex17` videos show the three styles.
  - Same params, labels, cues: `examples.live.test.ts` `"%s runs with the values of %s (AC16)"`, `"%s shows every shared label (AC16)"`, `"%s places a missing cue after the one before it (AC16)"`; `prompt-input.test.ts`. The realistic page shows no `blend` label (one caption covers both beats); the test asserts that exception.
  - `init`: `cli/test/init.test.ts` `"scaffolds one animated spec with its page in every style (014 AC16)"` and the overwrite cases; probe of the real command wrote them and refused a second run.

## Test Results

Run by the verifier, Node 24.11.1, three groups in parallel:

```
layer-scene      test/examples.live.test.ts         105 passed
layer-scene      test/browser.live.test.ts           30 passed, 1 failed (15 s timeout under load); alone: 31 passed
layer-scene      test/schema.test.ts                  9 passed
layer-scene      test/render.test.ts                  2 passed
layer-scene      test/prompt-input.test.ts           18 passed
cli              test/scene-layer.live.test.ts        5 passed, 5 failed under load; alone: 10 passed
cli              test/scene-style.test.ts            14 passed
cli              test/check-motion.test.ts           27 passed
cli              test/validate.test.ts               12 passed
cli              test/init.test.ts                    9 passed
cli              test/render.test.ts                 15 passed
cli              test/scene-audio-paths.test.ts      13 passed
cli              test/render-pipeline.test.ts        15 passed
renderer-canvas  test/painters.test.ts                8 passed
encoder-ffmpeg   test/argv.test.ts                    4 passed
claude           test/generated-assets.test.ts        7 passed
specclaw-verify size                                  exit 0: 3562 production lines, cap 400, waiver in proposal.md
specclaw-review verdict                               exit 0: CLEAN, 17 rounds, final pass 919455a, last round 0 blockers, 0 majors, 2 minors
```

Reported by the builder, not run by the verifier: at HEAD with load about 12, `renderer-canvas` 50/50 and `layer-scene` 165/165; each had one failure at load above 100 (a speed ceiling and a 15 s timeout).

Not run or checked: workspace build, lint and full test; quality scan; preset check; a timed render; watching the videos at full speed (single frames only). The review verdict notes "fix proof not proven": no `review.test_command` is configured.

## Issues Found

None blocks the merge.

1. **Verifier's own slip:** a shell quoting error made one probe `render` run for real (scratch `x.mp4`, finished 14:30), against the instruction not to render. It overlapped the builder's renders, so their wall times may be inflated. No repository file was touched.
2. **NFR3 not re-timed at HEAD** (see AC10).
3. **`evidence.md`** was updated by the builder while this pass ran (code 919455a: 834 passed, 1 skipped). Its test, build, lint and quality-scan results are the builder's, not re-run here.
4. **Unknown flags are ignored:** `render` and `preview` read only `--style <name>`, so a form such as `--style=cartoon` or a misspelled flag renders the spec's own pages with no message (from reading `findFlagValue`; a single argument `"--style 2d"` was seen to be ignored). The same is true of the other flags of these commands.
5. **`--style` sets `blur` itself** (1 for realistic, else 2) on a swapped page, replacing the spec's value. Intentional and commented in the code.
6. **A failed render can leave a partial output file** (48-byte `.mp4` after the throwing page).
7. **Open review minors in `follow-ups.md`:** late page errors are not reported (round 11), beat times written twice in the realistic page and a stale `init` header comment (round 17).
8. **Preset check:** `evidence.md` reports exit 1; `main` also fails.

## History

The second pass (HEAD 5b15a19) was FAIL on the size cap alone, before the waiver. The builder then added this note to it.

### Changes After The Second Report

Written by the builder, not the independent verifier. Three tests in `cli/test/scene-layer.live.test.ts` were added or
changed after the checks above, and no product code:

- **AC3:** the text in "counts the page's time from the layer's start, under later text" now overlaps the scene, and the
  test counts green pixels on the moving bar itself.
- **AC2, AC7:** "`claudevid render` exits 1 on %s and says why" runs the real command on a throwing page, a missing file
  and a symlink that leads outside the spec's folder.
- **Preset-check counts** in `evidence.md` were taken again: 113 on `main`, 114 on this branch.

The `cli` package's tests pass afterwards (143). AC10, AC13 and AC14 still rest on the measurements in `evidence.md`.
