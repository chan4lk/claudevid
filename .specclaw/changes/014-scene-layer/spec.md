# Spec: Scene layer (3D first)

**Change:** 014-scene-layer · **Created:** 2026-12-22

## Functional requirements

- **FR1** A `scene` layer: `src`, `width`, `height`, and optional `params` (JSON object), `cues` (name to seconds),
  `blur` (whole number 1–8, default 1), plus the usual `x`, `y`, `start`, `duration`, `animation`.
- **FR2** `src` is a plain path relative to the spec file. The CLI resolves it to a real file inside the spec's folder,
  symlinks followed, with a JSON-pointer diagnostic when it is missing or outside.
- **FR3** The page exposes `window.scene = { duration, ready?, seek(t) }`. `t` is seconds since the layer started.
  `params` and `cues` are readable as `window.sceneInput` before any page script runs.
- **FR4** Import names work without setup: `claudevid/motion`, `claudevid/stage3d`, `three`, `three/addons/…`.
- **FR5** Frames come from a pool of Chrome pages that render ahead, and are painted in order as an ordinary layer:
  opacity, position, cross-fade, captions and audio behave as for other layers.
- **FR6** `blur: N` averages N sub-frames over a 180-degree shutter.
- **FR7** `claudevid check-motion <video> [--max-frozen <percent>] [--min-hold <seconds>]` prints the frozen share and
  the longest hold, and exits 1 above the limit.
- **FR8** Browser library `claudevid/motion`: smooth, spring, drift, seeded random, camera path. `claudevid/stage3d`:
  the stylized 3D kit (studio, token, label, tube, attention fan, blend orb, cache rack, layer stack, counter, captions).
- **FR9** An example spec and scene (prefill, attention, decode) driven by `params` and `cues`.
- **FR10** `cartoon` and `realistic` kits with an example each.

## Non-functional requirements

- **NFR1 Isolation.** A page may load only files in its own folder and the bundled library. Every other request,
  including WebSocket and WebRTC, is refused.
- **NFR2 Determinism.** The same `t` gives the same pixels, whatever order frames are drawn in.
- **NFR3 Speed.** The 3D example renders at 1080p60 with `blur: 2` in at most 5x real time on an M3 Pro.
- **NFR4** Specs without a `scene` layer never start or need Chrome.

## Acceptance criteria

- **AC1** `parseSpec` accepts a valid scene layer; rejects a URL `src`, `blur` 0 or 9, and a non-numeric cue.
- **AC2** `validate` and `render` name `/scenes/0/layers/0/src` for a missing file and for a symlink that leaves the folder.
- **AC3** A rendered frame shows the page at the right local time, at the layer's x/y, under a text layer drawn after it.
- **AC4** A scene with no `animation` on any layer still changes from frame to frame (the hold-frame shortcut is off for it).
- **AC5** Requests to another host, to `file://` and to a path outside the page's folder all fail inside the page.
- **AC6** The same frames requested in two different orders are byte-identical.
- **AC7** A page that throws in `seek`, never defines `window.scene`, or hits a missing Chrome fails the render with a
  message naming the scene file, exit 1, no hung FFmpeg process and no Chrome left running.
- **AC8** `blur: 4` on a moving edge gives intermediate pixel values; `blur: 1` does not.
- **AC9** `check-motion` exits 1 on a frozen clip and 0 on a moving one.
- **AC10** The 3D example renders through `claudevid render` at 1080p60, 0 s frozen (0.5 s holds), within NFR3.
- **AC11** Changing `params.tokens`, weights and cues changes the example without editing the kit; Sinhala tokens show
  with correct conjuncts.
- **AC12** A pure red, green and blue frame decodes within 4 levels when read as the file's tagged colour space.
- **AC13** The packed tarball, installed in an empty folder, renders the 3D example.
- **AC14** The `cartoon` and `realistic` examples pass AC10's freeze check.
- **AC15** The director prompt, JSON schema and skill describe the scene layer.
- **AC16** (added 2026-12-22 at the operator's request) `render` and `preview` take `--style 3d|cartoon|realistic`, which
  swaps every page named `<name>-<style>.html`. The three example pages accept the same params, labels and cues.
  `claudevid init` writes the example with all three pages. An unknown style, a missing version or a spec with no styled
  page fails with a message.

## Edge cases

- Layer longer than `scene.duration`: `t` is clamped to `duration`; layer shorter: the rest is not drawn.
- Two scene layers active at once, and the same `src` used twice with different `params`: separate pages.
- `render --scale` and `preview --sheet` work with scene layers.
