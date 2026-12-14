# Explainer video: the baked photoreal render pipeline for three.js

The sources of a video that explains how `webgpu_lightmap_baking` renders photoreal interiors on a wide range of devices: direct light computed live, bounced light in a light map, a grid of light probes for what has no light map, box-projected reflection probes for metal and glass, TAAU to shade fewer pixels, and first-person navigation. Each layer fixes the flaw the one before it leaves visible.

The video is built from text. The narration is `script.json`. Each of its segments has a diagram, a module in `diagrams/` that draws SVG, places captured clips of the real example, and times both against the words of the voiceover. The edit is a [HyperFrames](https://www.npmjs.com/package/hyperframes) project that `tools/edit.js` generates, so nothing is timed by hand: change a sentence, and the picture follows the new recording.

- [docs/diagrams.md](docs/diagrams.md): how to write a diagram.

## Layout

```
script.json   the narration, one segment at a time, with its section
shots.js      the shots of the real example, from shots/: page query, frames, and tracks of camera and scene state
page/         scene.html runs examples/webgpu_lightmap_baking.html, driver.js steps it frame by frame, measure.js times it
diagrams/     <segment>.js: the picture of a segment
shared/       explainer.css (the look), components.js (title, agenda, section, captions, mark),
              draw.js (SVG), timeline.js (tweens)
tools/        vo.js  capture.js  edit.js  preview.js  build.js  measure.js
measurements.json   what measure.js found, which the cost diagrams show
```

Nothing a tool writes lands in the repository. Audio, clips, generated projects, stills and videos go to the output root, `~/Coding/OpenSource/three.js-explainers/baked-lighting` by default; set `BAKED_EXPLAINER_OUT` to change it.

## The branch to capture from

The clips are captured from `examples/webgpu_lightmap_baking.html` with the kitchen, the bathroom and the living room, which is on the branch `lightmap-kitchen-scene` of `bhouston/three.js` (PR bhouston/three.js#284) and not on `dev` yet. This folder is kept on `dev` alone; to capture, copy or link it into a worktree of that branch:

```sh
git worktree add ../three-baked-capture bhouston/lightmap-kitchen-scene
cp -R utils/baked-lighting-explainer ../three-baked-capture/utils/
cd ../three-baked-capture
node utils/build/dev.js             # the build/ stubs that serve src/, never committed
python3 -m http.server 8123         # or npm run dev
echo http://127.0.0.1:8123/ > ~/Coding/OpenSource/three.js-explainers/baked-lighting/.dev-url
```

## Running it

It needs Node 22, `ffmpeg`, Google Chrome (the clips are captured on the real GPU, and a software adapter is refused), and `whisper-cli` of whisper.cpp with the model `ggml-base.en.bin` in `<output root>/models/` (or at `WHISPER_MODEL`), which times the words of the voiceover.

```sh
cd utils/baked-lighting-explainer && npm install

node tools/build.js --draft     # 960 × 540, 10 frames per second: <output root>/out/draft.mp4
node tools/build.js             # 1920 × 1080, 30 frames per second: <output root>/out/final.mp4

node tools/preview.js refl-1 --cues "Box projection|line up"     # stills of one segment
node tools/capture.js k-full --draft --still 0,200               # frames of a shot, to <output root>/stills/
node tools/capture.js k-full --draft --still 0 --set resolution=1024,maxRaysPerTexel=256   # with a quick bake, to scout a camera
```

| Stage | Input | Output, below the output root |
| --- | --- | --- |
| Voiceover | the `text` of a segment | `audio/<segment>.wav` and `<segment>.words.json`, the start of each word |
| Capture | a shot of `shots.js` | `clips/<mode>/<shot>.mp4` |
| Edit | the script, the diagrams, the word times | `edit/<mode>/<layer>/`, a HyperFrames project |
| Render | the projects | `out/<mode>/picture.mp4`, `labels.mov`, `captions.mov`, `brand.mov`, `voiceover.wav`, `captions.srt` |
| Composite | the layers | `out/draft.mp4` or `out/final.mp4` |

Each stage runs again only when its input changed.

**Layers.** The video is kept in layers, so that one of them can change without the others: `picture.mp4` (the clips, the drawn diagrams and the cards), `labels.mov` (what a diagram draws over a clip, and the section names), `captions.mov`, `brand.mov` (the mark in the corner) and `voiceover.wav`. The three `.mov` are on a transparent ground. ffmpeg lays them over each other; they stay in `<output root>/out/<mode>/` with `captions.srt`, to be laid over each other in another editor too. A layer is made again only when it changed: a reworded label renders the labels alone, another take of a sentence moves what is timed to it.

**Changing things.** Every change is a text edit followed by `node tools/build.js --draft`, which redoes only what the edit touched:

| To change | Edit | Redone |
| --- | --- | --- |
| a sentence | `text` in `script.json` | its voiceover, then the layers timed to it |
| a pronunciation, the voice, the tempo | `say`, `voiceId`, `speed` in `script.json` | the voiceover |
| a label, or a drawn diagram | `diagrams/<segment>.js` | the labels, or the picture |
| a camera move, or what a clip shows | a shot in `shots/` | that clip, then the picture |
| the order, or a new segment | `segments` in `script.json`, and a diagram for it | what moved |

**Voiceover.** `tools/vo.js` speaks a segment again only when its text or the voice changed. With `ELEVENLABS_API_KEY` in the environment or in `.env` of the output root or of the folder above it, it calls ElevenLabs. Without a key it lists the segments to speak in `audio/todo.json`; a recording made elsewhere is brought in with `node tools/vo.js --import <segment> <file>`. `say` in `script.json` maps what is written to how it is pronounced, and `speed` is the tempo the recording is played at.

**Clips.** `page/scene.html` loads the example itself: it takes the import map and the module of `examples/webgpu_lightmap_baking.html`, replaces its animation loop, and appends `page/driver.js` to the module, where it shares the scope of the example. The video therefore shows the example, and the page stops with an error when the example no longer has the lines it replaces. The query of a shot sets the `params` of the example before its first bake (`scene`, the light groups, `softShadows` and so on), and the page waits for the light map and the probes before it reports ready. It then renders only through `window.__explainer.step()`, at a fixed time step. The tracks of a shot are the state of a frame: `camera`, the `output` and unwrap `overlay` of the example, `details` (whether what has no light map is shown), `probes` and `reflections` (the intensity of the probe grid and of the reflection probes), `grid` and `boxes` (their helpers), `scale` (the resolution under TAAU) and `move` (an object moved from where it stands). Shots that are wiped against each other share their camera and differ only in that state. A diagram places a clip with `d.video()` or `d.strips()`; a slot longer than its clip plays it slower.

## Measurements

`node tools/measure.js` bakes each room in a 1920 by 1080 page and writes `measurements.json`, which `fast-1`, `fast-3`, `ship-1` and `cost-2` to `cost-5` read their numbers from, and prints the table below. Run it again after the example or the rooms change, and build. `node tools/measure.js --assets` only refreshes the sizes of the models and the materials, without baking.

- **Bake.** The first bake unwraps the room and builds its BVH, a second one only traces. The probe grid and the reflection probes are also timed alone. The memory is the most that `renderer.info.memory` reported during the bake.
- **Delivered.** No exporter writes the bake into a glTF yet, so the sizes are of what one would hold. The light map is encoded as an Ultra HDR JPEG: a JPEG of the image clamped to the display range and a JPEG of its gain map, both at quality 0.9, without the metadata between them. The probe grid is 27 half floats per probe, the coefficients of its L2 spherical harmonics. Each reflection probe is resampled to a 1024 by 512 latitude-longitude image and encoded like the light map.
- **Model and materials.** The `.glb` of the room and the `.mtlx` and `materials.json` files it loads, as they are on disk: the kitchen with one of its three schemes. The materials are procedural, so no room downloads a texture for them.
- **Frame.** With vsync and the frame rate limit off, frames are submitted as fast as the GPU completes them for several seconds, each state in turn, and the frame time is the reciprocal of the frames completed. The view is from the doorway, with TAAU at 0.75 of the resolution and, last, at the full resolution. Ambient occlusion is off, in the measurements and in the clips: `page/driver.js` clears the `sao` of the example.

Measured on 2026-12-14 on an Apple M3 MacBook Air, at the 2048² light map the example bakes by default:

| Measure | Kitchen | Bathroom | Living room |
| --- | --- | --- | --- |
| Bake, first: unwrap, BVH, light map, probes (s) | 19.6 | 12.1 | 35.7 |
| Bake again: light map, probes (s) | 21.5 | 12.7 | 16.3 |
| Probe grid alone (s) | 3.23 | 0.27 | 2.93 |
| Reflection probes alone (s) | 0.49 | 0.26 | 0.43 |
| GPU memory at the peak of the bake (MB) | 593 | 639 | 630 |
| Light map, Ultra HDR JPEG (MB) | 0.50 | 0.45 | 0.62 |
| Light probes (KB) | 38 (10 × 6 × 12) | 21 (6 × 6 × 11) | 106 (12 × 12 × 14) |
| Reflection probes, Ultra HDR JPEG (MB) | 0.35 (5) | 0.34 (5) | 1.19 (10) |
| Total baked lighting delivered (MB) | 0.89 | 0.81 | 1.92 |
| glTF model (MB) | 1.69 | 0.65 | 1.34 |
| MaterialX materials (KB) | 75 (29) | 49 (21) | 55 (27) |
| Model, materials and baked lighting (MB) | 2.65 | 1.51 | 3.31 |
| Baked layers on the GPU (MB) | 63 | 63 | 83 |
| Frame, direct light only, TAAU 0.75 (ms) | 6.1 | 5.4 | 4.8 |
| Frame, with the light map (ms) | 6.3 | 5.4 | 4.9 |
| Frame, with the light probes (ms) | 6.3 | 5.4 | 4.9 |
| Frame, all layers, TAAU 0.75 (ms) | 6.3 | 5.5 | 4.9 |
| Frame, all layers, full resolution (ms) | 9.9 | 8.6 | 7.3 |

## script.json

A segment is one stretch of narration and one diagram. It lasts as long as its voiceover plus `pad` (0.5 s), or `duration` if that is longer.

| Field | |
| --- | --- |
| `id` | Names its audio and its diagram, `diagrams/<id>.js`. |
| `text` | The narration, which is also the captions. |
| `diagram` | Another module to draw it, when several segments share one. |
| `section` | Starts a section: a card lists all sections with this one marked, and its name stays at the top left. |
| `title` | `{ kicker, text, sub }`, a full-frame card. |

The first segment, `thumb`, is one second without narration and without a fade: its first frame is the thumbnail that Twitter / X and other players show for the video.
