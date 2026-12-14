# Explainer video: the baked photoreal render pipeline for three.js

The sources of a video that explains how `webgpu_lightmap_baking` renders photoreal interiors on a wide range of devices: direct light computed live, bounced light in a light map, a grid of light probes for what has no light map, box-projected reflection probes for metal and glass, TAAU to shade fewer pixels, and first-person navigation. Each layer fixes the flaw the one before it leaves visible.

The video is built from text. The narration is `script.json`. Each of its segments has a diagram, a module in `diagrams/` that draws SVG, places captured clips of the real example, and times both against the words of the voiceover. The edit is a [HyperFrames](https://www.npmjs.com/package/hyperframes) project that `tools/edit.js` generates, so nothing is timed by hand: change a sentence, and the picture follows the new recording.

- [docs/diagrams.md](docs/diagrams.md): how to write a diagram.

## Layout

```
script.json   the narration, one segment at a time, with its section
shots.js      the shots of the real example, from shots/: page query, frames, and tracks of camera and scene state
page/         scene.html runs examples/webgpu_lightmap_baking.html, and driver.js steps it frame by frame
diagrams/     <segment>.js: the picture of a segment
shared/       explainer.css (the look), components.js (title, agenda, section, captions, mark),
              draw.js (SVG), timeline.js (tweens)
tools/        vo.js  capture.js  edit.js  preview.js  build.js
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
