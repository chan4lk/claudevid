# Proposal: Scene layer — cartoon, 3D and realistic animation from a seekable browser scene

**Created:** 2026-12-22
**Status:** ✅ Approved

## Problem

claudevid can move a text, rect, image or code layer in, and nothing else. `packages/motion/src/presets.ts` ships nine
entrance presets on six channels; exits are rejected with a diagnostic; there are no paths, keyframes, camera,
characters or 3D. Videos built with it are slides:

- Measured with `freezedetect` (-60 dB, 1.5 s or longer): AI Model Factory sessions 1–5 are frozen for 89–93% of their
  running time.
- 10 s windows of comparable channels (0.5 s or longer): Kurzgesagt 0%, Branch Education 0%, ByteByteGo 9%,
  3Blue1Brown 62% (deliberate holds).

The operator wants AI explainers (prefill, decode, self-attention) in cartoon, 3D and realistic styles with very smooth
motion.

## Proposed Solution

One new layer type, `scene`: a local HTML/JS page drawn in headless Chrome and seeked frame by frame.

```json
{ "type": "scene", "src": "scenes/attention.html", "x": 0, "y": 0, "width": 1920, "height": 1080,
  "params": { "tokens": ["The", "cat", "sat", "on", "the"] }, "cues": { "attend": 10.2 } }
```

1. **Contract.** The page exposes `window.scene = { duration, ready?, seek(t) }`. The picture is a pure function of `t`
   and `params`. `cues` are times in seconds, so motion lands on the narration.
2. **Renderer.** Frames come from a small pool of Chrome pages and are composited as an ordinary layer, so narration,
   external audio, captions, transitions and encoding stay as they are. Optional sub-frame motion blur.
3. **Motion library.** Closed-form springs, smooth easing, camera paths and seeded noise, plus the explainer parts that
   proved useful in the spikes: token, attention fan, KV cache rack, layer stack, rolling counter.
4. **Style kits.** `cartoon` (SVG/canvas characters), `stylized3d` and `realistic` (Three.js), each with one example scene.
5. **Quality gate.** `claudevid check-motion <mp4>` reports frozen time and fails above a limit.
6. **Isolation.** A scene page is code. It may load only files under the spec's folder and the bundled library; every
   network request is refused.

## Evidence (throwaway spikes, branches `spike/014-*`)

- 1080p60: 13.5 ms per frame for the 2D test scene, 16.4 ms for the 3D one, with 3 pages, on an M3 Pro (about real time).
- Six sampled frames were byte-identical across separate runs and seek orders.
- Stylized 3D, 24 s, 60 fps, 2 sub-frames: rendered in 64 s, 0 s frozen.

## Scope

### In Scope
- `scene` layer, its renderer, the motion library, three style kits with examples, `check-motion`, 60 fps output,
  explicit bt709 colour tags, director prompt and skill docs, a Sinhala text test.

### Out of Scope
- Re-making the published AI Model Factory sessions (a content change in `bistec-process-docs`).
- Blender, path tracing and generated footage. A `video` layer for such clips can follow.
- A visual editor.

## Impact

- **Files Affected:** about 30 (new `packages/layer-scene`; `core`, `renderer-canvas`, `cli`, `claude`, packaging)
- **Complexity:** large
- **Risk:** medium
- **Size:** architectural — a new subsystem and a contract that scene authors depend on
- **New dependencies:** `playwright-core` (Apache-2.0), `three` (MIT); an installed Chrome is needed only for `scene` layers

## Open Questions

- Which style leads? **Decided 2026-12-22 by the operator: 3D first.** `stylized3d` ships first; `cartoon` and `realistic` follow as they are ready.
- The review panel (party mode) was not run; the operator approved the proposal directly.

Size waiver: the operator waived the 400-line cap on 2026-12-22; the engine and its three styles were built and tested together.
