# claudevid

Make explainer videos from a JSON file. You (or Claude) describe the scenes, layers, timing and narration in a
`VideoSpec`; claudevid checks it and renders an MP4 on your own machine.

- **Text, code, shapes and images** with built-in animations
- **Animated scenes** in 3D, cartoon and realistic styles, drawn frame by frame from an HTML page
- **Narration** from a local text-to-speech model, or your own recordings
- **Captions** aligned to the narration, word by word
- **Claude integration:** `claudevid generate` writes a spec from a prompt, and a skill teaches Claude Code to do the same

## Samples

Each sample explains how a language model reads a prompt and writes the next word. Click a preview to open the full video
(24 to 25 s, no sound).

| 3D | Cartoon |
|---|---|
| [![3D sample: coloured token blocks and a shelf of keys](docs/samples/3d.gif)](docs/samples/3d.mp4) | [![Cartoon sample: token characters in a kitchen](docs/samples/cartoon.gif)](docs/samples/cartoon.mp4) |
| **Realistic** | **3D, in Sinhala** |
| [![Realistic sample: word cards in a wooden card catalogue](docs/samples/realistic.gif)](docs/samples/realistic.mp4) | [![3D sample with Sinhala labels](docs/samples/3d-sinhala.gif)](docs/samples/3d-sinhala.mp4) |

The first three come from one spec, rendered with a different `--style`. The samples here are reduced to 720p; claudevid
rendered them at 1080p, 60 fps.

## Install

You need [Node.js](https://nodejs.org) 22 or later, [FFmpeg](https://ffmpeg.org/download.html) on your `PATH`, and Google Chrome for
animated scenes. To use another Chromium, set `CLAUDEVID_CHROME` to its path.

```bash
git clone https://github.com/chan4lk/claudevid.git
cd claudevid
npx pnpm@10 install
npx pnpm@10 run package                  # builds claudevid-0.1.0.tgz
npm install -g ./claudevid-0.1.0.tgz
```

## Quick start

In an empty folder:

```bash
claudevid init                                                   # example specs in specs/
claudevid validate specs/example.json
claudevid render specs/example.json --out example.mp4
claudevid render specs/attention.json --style cartoon --out cartoon.mp4   # or 3d, realistic
```

A spec is a list of scenes, each with layers:

```json
{
  "version": 1, "width": 1920, "height": 1080, "fps": 30, "background": "#0b0f17",
  "scenes": [
    {
      "id": "intro",
      "duration": 3,
      "layers": [
        { "type": "text", "text": "Hello", "x": "center", "y": "center", "align": "center",
          "fontSize": 88, "color": "#ffffff", "animation": { "enter": "fade-up", "duration": 0.7 } }
      ]
    }
  ]
}
```

## Commands

| Command | What it does |
|---|---|
| `init` | Creates a config file and example specs |
| `validate <spec>` | Checks a spec and says how to fix what is wrong |
| `preview <spec>` | Renders a quick, low-bitrate draft; `--sheet <file>` makes a sheet of frames |
| `render <spec> --out <file>` | Renders the final video |
| `generate <prompt>` | Writes a spec from a prompt; needs `ANTHROPIC_API_KEY` |
| `batch <dir>` | Checks every spec or prompt file in a folder; `--render` also renders them |
| `check-motion <video>` | Reports how much of a video stands still |
| `models install` | Downloads the speech models in advance |
| `bench` | Measures render and encode speed |

### Options for `render`

| Option | Effect |
|---|---|
| `--profile final` | 18 Mbps, the default: a master for YouTube, about 2 GB for 15 minutes |
| `--profile web` | 8 Mbps: up to 55% smaller, for quicker copies and uploads |
| `--style 3d\|cartoon\|realistic` | Uses the version of each scene page in that style |
| `--captions` | Adds captions from the narration |
| `--captions-allow-partial` | With `--captions`: renders even if some scenes use recorded audio, which get no captions |
| `--audio-root <dir>` | Also allows recorded audio from this folder |
| `--cpu-encode` | Encodes with x264 instead of Apple's hardware encoder |
| `--force` | Overwrites an existing output file |

## Animated scenes

A `scene` layer plays a local HTML page as footage. The page sets `window.scene = { duration, seek(t) }`, and `seek(t)` draws the
picture at `t` seconds. It must depend on `t` alone, because several copies of the page render different frames at the
same time. The kits `claudevid/stage3d`, `claudevid/cartoon`, `claudevid/realistic` and `claudevid/motion` provide the building blocks.

The [video-generator skill](.claude/skills/video-generator/SKILL.md) has the full guide: scenes, recorded audio, captions and limits.

## Narration

A spec with `narration` downloads the Kokoro speech model (about 330 MB) on first use and keeps it for all projects. To use your own
voice, give a scene an `audio` file instead. Specs without narration need no model.

## Development

```bash
npx pnpm@10 run build
npx pnpm@10 run test
npx pnpm@10 run lint
```

| Folder | Contents |
|---|---|
| `packages/core` | Spec schema, checks and timeline |
| `packages/renderer-canvas`, `packages/motion` | Drawing and animation |
| `packages/layer-code`, `packages/layer-captions`, `packages/layer-scene` | Code, caption and animated scene layers |
| `packages/audio` | Speech, alignment and mixing |
| `packages/encoder-ffmpeg` | Encoding and its profiles |
| `packages/claude` | Spec generation with Claude |
| `packages/cli` | The `claudevid` command |
