# Explainer video: improving ThreeJS's temporal antialiasing upscaler

The sources of a video that shows what three pull requests do to `TAAUNode` at half resolution, each as a wipe between the build before it and the build with it:

| Pull request | Change | After |
| --- | --- | --- |
| [mrdoob/three.js#35986](https://github.com/mrdoob/three.js/pull/35986) | Weight the current frame by sample coverage | FSR 2 `ComputeUpsampledColorAndWeight`, `Accumulate` |
| [mrdoob/three.js#35987](https://github.com/mrdoob/three.js/pull/35987) | A `textureBias` context, `log2( resolution scale )` in the scene pass | DLSS and FSR 2 integration guides |
| [mrdoob/three.js#35989](https://github.com/mrdoob/three.js/pull/35989) | Accumulate a per-pixel sample weight | FSR 2 `Accumulate`, `RectifyHistory`, Godot's TAA resolve |

The video opens and closes with `dev` against all of them merged, which also holds [#35985](https://github.com/mrdoob/three.js/pull/35985) (clamped texture loads) and [#35988](https://github.com/mrdoob/three.js/pull/35988) (history swap). Those two do not change the picture and are not explained; the second is in the cost of `all-2`.

Every wipe is the frame in two halves, a still camera on the left and a repeated pan on the right, and both sides of a line are TAAU at half resolution, sharpened as `webgpu_upscaling_taau` does. The output is 320 by 360 per half, enlarged three times in the final and twice in the draft, so the pixels are the same in both.

The pipeline is that of the video [Understanding temporal anti-aliasing and upscaling in three.js](https://www.youtube.com/watch?v=RhwEv4ZHN2M) (`utils/taa-explainer`, bhouston/three.js#302): the narration is `script.json`, each of its segments has a module in `diagrams/` that draws SVG, places captured clips and times both against the words of the voiceover, and `tools/edit.js` generates a [HyperFrames](https://www.npmjs.com/package/hyperframes) project from them. Nothing is timed by hand.

- [docs/diagrams.md](docs/diagrams.md): how to write a diagram.

## Layout

```
script.json   the narration, one segment at a time, with its section
shots.js      the shots of the real renderer: build, scene, frames, and tracks of camera and animation
page/         scene.html: Littlest Tokyo and a challenge scene through TAAU, stepped frame by frame, on any build
diagrams/     <segment>.js: the picture of a segment. _wipe.js is the two halves with results on plates
shared/       explainer.css (the look), components.js (title, agenda, section, captions, mark),
              draw.js (SVG), timeline.js (tweens), taa2d.js (sampling in two dimensions)
tools/        builds.sh  vo.js  capture.js  edit.js  preview.js  build.js
```

Nothing a tool writes lands in the repository. Audio, clips, generated projects, stills and videos go to the output root, `~/Coding/OpenSource/three.js-explainers/taau` by default; set `TAAU_EXPLAINER_OUT` to change it.

## Builds

A clip is captured from one of six three.js checkouts, which `tools/builds.sh` makes as worktrees below `TAAU_EXPLAINER_BUILDS` (`~/Coding/.worktrees/taau-explainer-builds`) from mrdoob/three.js:

| Build | three.js | Wiped against |
| --- | --- | --- |
| `dev` | `dev` | |
| `pr35986` | the head of PR 35986 | `dev` |
| `pr35987` | the head of PR 35987 | `dev` |
| `pr35989-before` | the parent of the last commit of PR 35989: PR 35988 and PR 35986, which it builds on | |
| `pr35989` | the head of PR 35989 | `pr35989-before` |
| `all` | PR 35989 merged with PR 35985 and PR 35987 | `dev` |

```sh
utils/taau-explainer/tools/builds.sh        # from the root of a three.js clone; run again to move to the current heads
```

`tools/capture.js` serves these folders and `page/` itself, and the page imports three.js from `src/`, so a build needs no `npm install` and no dev server. The page sets the `textureBias` context in the scene pass on every build, as the example of PR 35987 does; a build without that PR ignores it.

## Running it

It needs Node 22, `ffmpeg`, Google Chrome (the clips are captured on the real GPU, and a software adapter is refused), and `whisper-cli` of whisper.cpp with the model `ggml-base.en.bin` in `<output root>/models/` (or at `WHISPER_MODEL`), which times the words of the voiceover.

```sh
cd utils/taau-explainer && npm install

node tools/build.js --draft     # 1280 × 720, 15 frames per second: <output root>/out/draft.mp4
TAAU_EXPLAINER_DRAFT_FPS=30 node tools/build.js --draft   # the draft with every frame, to judge flicker
node tools/build.js             # 1920 × 1080, 30 frames per second: <output root>/out/final.mp4

node tools/preview.js cov-3 --cues "Detail that stayed|It costs"   # stills of one segment
node tools/capture.js still-dev --draft --still 90                  # one frame of a shot, to <output root>/stills/
```

| Stage | Input | Output, below the output root |
| --- | --- | --- |
| Voiceover | the `text` of a segment | `audio/<segment>.wav` and `<segment>.words.json`, the start of each word |
| Capture | a shot of `shots.js` | `clips/<mode>/<shot>.mp4`, half of the frame wide |
| Edit | the script, the diagrams, the word times | `edit/<mode>/<layer>/`, a HyperFrames project |
| Render | the projects | `out/<mode>/picture.mp4`, `captions.mov`, `brand.mov`, `captions.srt` |
| Composite | the layers | `out/draft.mp4` or `out/final.mp4` |

Each stage runs again only when its input changed: a clip when its shot, the page or the TAAU sources of its build changed, a voiceover when its text changed.

**Voiceover.** With `ELEVENLABS_API_KEY` in the environment or in `.env` of the output root or of the folder above it, `tools/vo.js` calls ElevenLabs. Without a key it lists the segments to speak in `audio/todo.json`; a recording made elsewhere is brought in with `node tools/vo.js --import <segment> <file>`. `say` in `script.json` maps what is written to how it is pronounced, and `speed` is the tempo the recording is played at.

**Clips.** `page/scene.html` takes `?build=` (a folder of the builds), `?scene=tokyo` (Littlest Tokyo, as `webgpu_upscaling_taau.html`) or `?scene=challenge` (text, stripes, wires thinner than a pixel and a checker to the horizon), and `?res=360`, the height of the output: it is enlarged to the window without filtering, by a whole factor. The page renders only through `window.__explainer.step()`, at a fixed time step. A shot of `shots.js` is that query, a number of frames, and tracks (`camera` and `time` of the animation), each one value or keyframes. `still-*` rests on the storefronts with the animation stopped, `pan-*` goes across them and back every six seconds while the animation runs, and `bars-*` rests on the challenge scene. Shots that are wiped against each other differ only in their build.

## The numbers

The results on the plates and in the narration are those of the pull requests: PSNR, sharpness and flicker against a 16× supersampled reference at 640 × 360 output and half resolution input, and the time per frame of `webgpu_upscaling_taau` at 1920 × 1080 on an Apple M3, measured as sustained throughput with vsync off. Those of all pull requests together are of the same harness on the `all` build.

## script.json

A segment is one stretch of narration and one diagram. It lasts as long as its voiceover plus `pad` (0.5 s), or `duration` if that is longer.

| Field | |
| --- | --- |
| `id` | Names its audio and its diagram, `diagrams/<id>.js`. |
| `text` | The narration, which is also the captions. |
| `diagram` | Another module to draw it, when several segments share one. |
| `section` | Starts a section: a card lists all sections with this one marked, and its name stays at the top left. |
| `title` | `{ kicker, text, sub }`, a full-frame card. |

The first segment, `thumb`, is one second without narration and without a fade: its first frame is the thumbnail that players show for the video.
