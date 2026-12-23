---
name: video-generator
description: Generate, validate, and render claudevid VideoSpec videos (JSON scene graphs compiled to MP4 by the claudevid pipeline).
---

# video-generator

This skill helps produce **claudevid** tech videos: you author a `VideoSpec` JSON document
(scenes, layers, animation, audio) and the claudevid CLI validates and renders it into an MP4.
Claude only ever produces the structured JSON — rendering, encoding, and audio muxing are handled
entirely by the pipeline.

## Prerequisite

`scripts/validate.mts` and `scripts/render.mts` are thin wrappers — they shell out to the
claudevid CLI rather than reimplementing validate/render logic — so the CLI has to be reachable
first. They locate it in one of three ways, in this order:

1. **Inside the claudevid monorepo**: `packages/cli/dist/cli.js`, which exists only after
   `pnpm build` at the repo root. This is checked first and wins unconditionally whenever that
   path exists relative to the script — i.e. whenever it's running from inside, or alongside, a
   claudevid monorepo checkout — even if a local dependency or global install is also present.
2. **Installed as a dependency** (a consumer project): `claudevid` resolved from `node_modules`.
   Install it with `npm install claudevid`. Only checked when no monorepo checkout is present.
3. **Installed globally** (`npm install -g claudevid`), so its bin is on `PATH`. This is the
   layout that suits a non-Node host project — a Python or Go repo gets the skill folder alone,
   with no `package.json` or `node_modules` of its own. Also only checked when no monorepo
   checkout is present.

If none is present the wrapper fails with a message naming all three options.

Rendering also needs **FFmpeg on `PATH`**, and a spec containing `narration` downloads the Kokoro
TTS model (~330 MB) on first use, into a machine-wide cache (`~/Library/Caches/claudevid/models`
on macOS, `~/.cache/claudevid/models` on Linux; override with `$CLAUDEVID_MODELS_DIR`) — so it is
fetched once per machine, not once per project. Specs without narration need neither a model nor
network.

Narration length is handled automatically: a `narration` block long enough to risk Kokoro's own
per-call token limit is split into several shorter, sentence-aligned blocks at spec-parse time, so
a single long block can't be silently cut off mid-sentence. There's no need to pre-chunk long
narration text by hand — writing it as one block is fine.

## Schema

`schemas/video-spec.schema.json` is the full JSON Schema for `VideoSpec` — a byte-identical,
generated copy of `packages/claude/schemas/video-spec.schema.json`. Use it as the source of truth
for field names, types, and constraints when authoring a spec.

## Examples

`examples/` contains four worked specs (byte-identical copies of `packages/claude/examples/`):

- `simple-title.json` — minimal two-scene spec: a title card followed by a bullet-point scene,
  using only `text` and `rect` layers. Good starting point for a short, text-only clip.
- `code-demo.json` — a two-scene spec pairing a `text` intro with a `code` layer, showing how to
  present a real code snippet with language/theme.
- `tutorial.json` — a longer, four-scene walkthrough built from `text` and `rect` layers, showing
  how to pace a multi-step explanation across several scenes.
- `vertical-short.json` — a `1080x1920` portrait spec (same layer types as `simple-title.json`),
  showing how to target a vertical/social-clip aspect ratio.

## Validating and rendering

Both scripts are plain Node ESM scripts (no build step of their own needed) — the workspace
requires Node >=22, which runs TypeScript directly. The `.mts` extension is deliberate: it marks
these as ESM regardless of the host project's `package.json` `type` field, so they work both in
this repo and in a consumer project installed from the published package:

```bash
node scripts/validate.mts <spec-file>
node scripts/render.mts <spec-file> --out <output.mp4>
```

Each script forwards its argv verbatim to the built CLI's `validate`/`render` command and exits
with that command's exit code. Always validate a spec before rendering it.

## Scene layers: cartoon, 3D and realistic animation

A `scene` layer plays a local HTML page as footage. Use it when an idea needs a moving picture
rather than text on a slide:

```json
{ "type": "scene", "src": "attention-3d.html", "x": 0, "y": 0, "width": 1920, "height": 1080,
  "blur": 2, "params": { "tokens": ["The", "cat", "sat"] }, "cues": { "attention": 9.5 } }
```

It needs Google Chrome on the machine (or `CLAUDEVID_CHROME=<path to a Chromium binary>`).

**Start from an example.** `claudevid init` writes `specs/attention.json`, an explanation of prefill,
attention and decode, with its page in each style. Change `params` and `cues` there, and choose the
style when you render:

```bash
claudevid render specs/attention.json --style cartoon --out video.mp4   # 3d, cartoon or realistic
```

Add `--profile web` to `render` for a file less than half the size (8 Mbps instead of 18).

`--style` works with `render` and `preview`. It swaps every page named `<name>-<style>.html` for its
version in the chosen style, and sets the `blur` that suits it. Without it, the `src` in the spec
decides. The three pages share their values: `tokens` (3 to 8), `output` (1 to 4), `weights`, `fontFamily`, the cues, and
the labels `tokens`, `prefill`, `attention`, `blend`, `decode`, `cache`, `model` and `weights` (the
realistic page has no `blend` caption). In any label, `{token}` is the last prompt word. A cue you leave out keeps its usual gap
to the one before. Keep labels plain
if you want to switch styles: `*stars*` (realistic) and `{query|text}` (cartoon) colour a phrase in one
style only.

For a new subject, build a page from the same kit:

| Import | Style |
|---|---|
| `claudevid/stage3d` | stylized 3D |
| `claudevid/cartoon` | 2D characters |
| `claudevid/realistic` | realistic materials and light; the slowest to render |
| `claudevid/motion` | easing, springs and seeded noise, for any style |
| `three`, `three/addons/…` | Three.js itself |

**The page's contract.** Set `window.scene = { duration, ready?, seek(t) }`. `seek(t)` draws the
picture at `t` seconds and must depend on `t` alone: several copies of the page render different
frames at the same time. So use no timers, `requestAnimationFrame`, CSS transitions, `Date.now()`
or `Math.random()`. `ready` is an optional promise for fonts and textures. Read
`window.sceneInput.params` and `window.sceneInput.cues` for the layer's values.

**Vertical and square videos.** The 3D example refills the frame. The cartoon and realistic ones keep
their 16:9 picture whole, with plain space above and below.

**Limits.** The page reaches only files in its own folder, never the network, so keep fonts and
images beside it. `src` must sit under the spec's folder. An error in the page, or a `console.error`, stops the render and
names the page.

**What makes it good.** Use 60 fps and `blur: 2` (`blur: 1` for the
realistic kit, which blurs motion itself). Keep something moving at all times, ease camera
moves over about 2 seconds, dim what is not being explained, move objects instead of swapping them,
and give each role one colour throughout. Take cue times from the measured narration. Then look at
`preview --sheet`, and check the finished video:

```bash
claudevid check-motion video.mp4 --max-frozen 5
```

It reports how much of the video stands still and exits 1 above the limit (default 10%).

## Captions are never hand-authored

Do not emit a layer with `"type": "captions"` when writing a `VideoSpec` by hand or via Claude
generation. Captions require frame-accurate word-level timings that only exist after narration
audio has been synthesized and forced-aligned — the render pipeline inserts the `captions` layer
itself (opt-in via `--captions`) once those timings are available. Authoring one directly will
fail schema validation (it requires a non-empty `words` array) or, if faked, produce fake timing
data.

## External audio per scene

A scene can carry a pre-recorded voice file instead of Kokoro narration — for a cloned or human
presenter voice — and still drive `duration: "auto"`:

```json
{ "id": "slide-03", "duration": "auto",
  "audio": { "src": "audio/slide-03.wav", "padStart": 0.4, "padEnd": 0.6 },
  "layers": [ ... ] }
```

- **`narration` xor `audio`.** A scene has one voice source; both together fail validation.
- **`src` is a plain file path**, relative to the spec file's directory (absolute paths are also
  accepted). URL schemes (`http://`, `pipe:`, `concat:`, `data:`, `file:`) are rejected by the
  schema. The file must exist, be a regular file, and sit under the spec's directory — or under
  the directory passed with `--audio-root <dir>` (accepted by `validate`, `render`, `preview`,
  `batch`, `generate`). Anything else is a validation diagnostic before any render starts.
- **Pads are silence.** `padStart` / `padEnd` (seconds, default 0) reserve quiet air before and
  after the audio inside the scene's window and count toward `duration: "auto"`. A cross-fade
  longer than the previous scene's `padEnd` prints an advisory warning: the next voice would
  start over this scene's speech.
- **Decoding is strict.** Any container ffmpeg reads (WAV, MP3, FLAC, …) is normalised to the
  voice track's sample rate, mono. An empty or truncated stream, a decode longer than 10 minutes,
  a stall past 2 minutes, or a length that disagrees with `ffprobe` fails the render rather than
  producing a silent scene.
- **Captions fail closed.** `--captions` refuses to run when any scene uses `audio` (there is no
  text to align). Pass `--captions-allow-partial` to caption only the narrated scenes; the render
  then writes `<out>.captions-skipped.json` beside the MP4 listing the scenes without captions.
- The old top-level `audio.track` field no longer exists; a spec that still carries it fails
  validation.
