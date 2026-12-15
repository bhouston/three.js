# Explainer video: soft shadows in three.js

The sources of a video that explains the shadow filters of mrdoob/three.js#35798: what soft shadows are, shadow maps, PCF, PCSS and ray traced soft shadows (RTSS).

The video is built from text. The narration is `script.json`. Each of its segments has a diagram, a module in `diagrams/` that draws SVG, places captured clips of the real renderer, and times both against the words of the voiceover. The edit is a [HyperFrames](https://www.npmjs.com/package/hyperframes) project that `tools/edit.js` generates, so nothing is timed by hand: change a sentence, and the picture follows the new recording.

- [docs/diagrams.md](docs/diagrams.md): how to write a diagram.

## Layout

```
script.json   the narration, one segment at a time, with its section
shots.js      the shots of the real renderer: page query, frames, and tracks of camera and scene state
page/         scene.html, the scene of examples/webgpu_shadowmap_soft.html stepped frame by frame
diagrams/     <segment>.js: the picture of a segment
shared/       explainer.css (the look), components.js (title, agenda, section, captions, mark),
              draw.js (SVG), timeline.js (tweens), shadow2d.js (shadow maps and the filters in two dimensions)
tools/        vo.js  capture.js  edit.js  preview.js  build.js
```

Nothing a tool writes lands in the repository. Audio, clips, generated projects, stills and videos go to the output root, `~/Coding/OpenSource/three.js-explainers/soft-shadows` by default; set `SOFT_SHADOWS_EXPLAINER_OUT` to change it.

## Running it

It needs Node 22, `ffmpeg`, Google Chrome (the clips are captured on the real GPU, and a software adapter is refused), and `whisper-cli` of whisper.cpp with the model `ggml-base.en.bin` in `<output root>/models/` (or at `WHISPER_MODEL`), which times the words of the voiceover.

```sh
# the dev server, from the root of the worktree. Put the URL it prints into the output root
npm run dev
echo http://localhost:8080/ > ~/Coding/OpenSource/three.js-explainers/soft-shadows/.dev-url

cd utils/soft-shadows-explainer && npm install

node tools/build.js --draft     # 960 × 540, 10 frames per second: <output root>/out/draft.mp4
node tools/build.js             # 1920 × 1080, 30 frames per second: <output root>/out/final.mp4

node tools/preview.js pcss-1 --cues "similar|divided by"   # stills of one segment
node tools/capture.js pier-pcss --draft --still 90          # one frame of a shot, to <output root>/stills/
node shared/shadow2d.js                                     # checks the 2D filters against the true visibility
```

| Stage | Input | Output, below the output root |
| --- | --- | --- |
| Voiceover | the `text` of a segment | `audio/<segment>.wav` and `<segment>.words.json`, the start of each word |
| Capture | a shot of `shots.js` | `clips/<mode>/<shot>.mp4` |
| Edit | the script, the diagrams, the word times | `edit/<mode>/<layer>/`, a HyperFrames project |
| Render | the projects | `out/<mode>/picture.mp4`, `captions.mov`, `brand.mov`, `captions.srt` |
| Composite | the layers | `out/draft.mp4` or `out/final.mp4` |

Each stage runs again only when its input changed.

**Layers.** The picture with the voiceover, the captions and the mark in the corner are rendered apart and laid over each other by ffmpeg. The captions and the mark are on a transparent ground. A layer is rendered again only when it changed: other captions or another `brand` in `script.json` leave the picture alone.

**Voiceover.** `tools/vo.js` speaks a segment again only when its text or the voice changed. With `ELEVENLABS_API_KEY` in the environment or in `.env` of the output root or of the folder above it, it calls ElevenLabs. Without a key it lists the segments to speak in `audio/todo.json`; a recording made elsewhere is brought in with `node tools/vo.js --import <segment> <file>`. `say` in `script.json` maps what is written to how it is pronounced, and `speed` is the tempo the recording is played at.

**Clips.** `page/scene.html` takes `?light=`, `?mode=` (Basic, PCF, PCSS, RTSS) and `?mapSize=`, and renders only through `window.__explainer.step()`, at a fixed time step. A shot of `shots.js` is that query, a number of frames, and tracks (camera, height of the sphere, rotation of the knot, size of the light, TRAA), each one value or keyframes. Shots that are wiped against each other differ only in their query. A diagram places a clip with `d.video()` or `d.strips()`; a slot longer than its clip plays it slower.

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
