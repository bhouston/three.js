# Explainer video: understanding temporal anti-aliasing and upscaling in three.js

The sources of a video that explains temporal anti-aliasing: where aliasing comes from, supersampling, MSAA and post-process anti-aliasing, then TAA (jitter, history, motion vectors, reprojection, depth rejection, neighbourhood clamping) and temporal upscaling, with short clips of the three.js TRAA and TAAU nodes.

The video is built from text. The narration is `script.json`. Each of its segments has a diagram, a module in `diagrams/` that draws SVG, places captured clips of the real renderer, and times both against the words of the voiceover. The edit is a [HyperFrames](https://www.npmjs.com/package/hyperframes) project that `tools/edit.js` generates, so nothing is timed by hand: change a sentence, and the picture follows the new recording.

- [docs/diagrams.md](docs/diagrams.md): how to write a diagram.

## Colour history in the diagrams

The construction follows [Salvi, slides 14–25](https://developer.download.nvidia.com/gameworks/events/GDC2016/msalvi_temporal_supersampling.pdf#page=14) and [Yang, Liu and Salvi, figure 6 and section 4.2](https://behindthepixels.io/assets/files/TemporalAA.pdf#page=6). A weighted average with nonnegative weights summing to one lies in the convex hull of its inputs. Treating the current neighbourhood as representative of past samples is an assumption. Jitter can make a thin feature disappear from that neighbourhood entirely.

The plots show red and green. The calculation uses all three channels. In `clamp-2` each channel is clamped independently to its observed range. In `clamp-3` the bounds are μ ± γσ per channel, with σ computed over all nine samples and γ set to one for this example. This box can exclude samples and extend beyond the observed range. The diagram compares clamping with intersecting the segment from history to the current sample. When that sample lies outside the variance box, the simulation uses the mean as a guaranteed interior target (on the boundary for a zero-width channel). That fallback is a design choice.

## Layout

```
script.json   the narration, one segment at a time, with its section
shots.js      the shots of the real renderer: page query, frames, and tracks of camera and scene state
assets/       stills that a diagram embeds (the Grand Theft Auto 6 frame of up-5, credit Rockstar Games)
page/         scene.html, the brass gallery, sunset road and Littlest Tokyo, stepped frame by frame
diagrams/     <segment>.js: the picture of a segment
shared/       explainer.css (the look), components.js (title, agenda, section, captions, mark),
              draw.js (SVG), timeline.js (tweens), taa2d.js (sampling, accumulation and clamping in two dimensions)
tools/        vo.js  capture.js  edit.js  preview.js  build.js
```

Nothing a tool writes lands in the repository. Audio, clips, generated projects, stills and videos go to the output root, `~/Coding/OpenSource/three.js-explainers/taa` by default; set `TAA_EXPLAINER_OUT` to change it.

## Running it

It needs Node 22, `ffmpeg`, Google Chrome (the clips are captured on the real GPU, and a software adapter is refused), and `whisper-cli` of whisper.cpp with the model `ggml-base.en.bin` in `<output root>/models/` (or at `WHISPER_MODEL`), which times the words of the voiceover.

```sh
# the dev server, from the root of the worktree. Put the URL it prints into the output root
npm run dev
echo http://localhost:8081/ > ~/Coding/OpenSource/three.js-explainers/taa/.dev-url

cd utils/taa-explainer && npm install

node tools/build.js --draft     # 960 × 540, 10 frames per second: <output root>/out/draft.mp4
TAA_EXPLAINER_DRAFT_FPS=30 node tools/build.js --draft   # the draft with every frame, to judge flicker
node tools/build.js             # 1920 × 1080, 30 frames per second: <output root>/out/final.mp4

node tools/preview.js clamp-2 --cues "three by three|Then we blend"   # stills of one segment
node tools/capture.js alias-on --draft --still 90          # one frame of a shot, to <output root>/stills/
node shared/taa2d.js                                        # checks the 2D sampler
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

**Clips.** `page/scene.html` takes `?scene=traa` with `?mode=off|traa|msaa|fxaa|velocity` (a wire cage, a brass railing, a polished knot and patterned tiles sampled without mipmaps) or `?scene=taau` with `?mode=native|bilinear|taau` (Littlest Tokyo, as `webgpu_upscaling_taau.html`: at half resolution for `bilinear` and `taau`). `?res=` is the height of the rendered image, 270 and 540 by default: it is enlarged to the frame without filtering, by a whole factor, so its pixels stay visible in the video, and a draft renders the same pixels as the final. The page renders only through `window.__explainer.step()`, at a fixed time step. A shot of `shots.js` is that query, a number of frames, and tracks (`camera`, and `spin` of the objects or `time` of the animation), each one value or keyframes. `msaa` is 4 samples in the scene pass, `fxaa` is FXAANode as `webgpu_postprocessing_fxaa.html` wires it, and `velocity` shows the motion vectors, hue for the direction and brightness for the distance (`?gain=` scales it). `alias-taau` is the same scene through TAAU, rendered at the same 270 lines and accumulated at 540. `alias-off`, `alias-on`, `alias-taau`, `alias-msaa`, `alias-fxaa` and `alias-velocity` (28 s) move, rest from `ALIAS_HOLD` for a wipe, and move on; in `spin-on` and `spin-velocity` (8 s) the camera rests and only the objects turn; `tokyo-native`, `tokyo-bilinear` and `tokyo-taau` (14 s) move in for 8 s and rest; `follow-plain` and `follow-fixed` (8 s) follow a car on a mountain road with smooth metal wheel covers (`?scene=follow&wheels=covers`, omit `wheels` for the original spokes), the second with `?depth=motion`, the disocclusion test of TRAA that follows moving surfaces (`TRAANode.usePreviousViewZ`, three.js PR mrdoob/three.js#35716: capture them from a checkout of it, with `TAA_EXPLAINER_URL`); `store-plain` and `store-bias` (8 s) rest on the storefronts through TAAU, the second with `?bias=auto`, the mip bias of the scene pass (it needs `textureBias` in the pass context, three.js PR bhouston/three.js#309). Shots that are wiped against each other differ only in their mode. A diagram places a clip with `d.video()` or `d.strips()`; a slot longer than its clip plays it slower.

## Branches to capture from

The capture page runs against a three.js checkout, and two pairs of clips need changes that are not on `dev` yet. Two branches of `bhouston/three.js` hold this folder on top of the exact three.js each was captured with:

| Branch | three.js | Clips |
| --- | --- | --- |
| `taa-explainer-capture` | `dev` with the `textureBias` of the pass context (PR bhouston/three.js#309) | all but `follow-*`; `store-bias` needs the bias |
| `taa-explainer-capture-follow` | the head of PR mrdoob/three.js#35716 (`TRAANode.usePreviousViewZ`) | `follow-plain`, `follow-fixed` |

In a worktree of each, run `node utils/build/dev.js` (the `build/` stubs that serve `src/`, never committed) and serve the root: `npm run dev` for the first, with its URL in `.dev-url`, and any static server for the second (`python3 -m http.server 8097`). Capture the two `follow-*` shots first, `TAA_EXPLAINER_URL=http://127.0.0.1:8097/ node tools/capture.js follow-plain follow-fixed`, then build as usual: a clip is captured again only when its shot or the page changed, so the build keeps them. The sources are edited on `taa-explainer` (this folder alone, on the fork's `dev`); copy the folder to the two capture branches after a change to `page/` or `shots.js`.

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
