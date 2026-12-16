# Explainer video: sampling noise in real-time rendering

The sources of a video on the random numbers behind stochastic screen-space effects (ambient occlusion, global illumination, reflections): Monte Carlo integration, hash functions (pcg4d, Jarzynski and Olano 2020), interleaved gradient noise (Jimenez 2014), Kronecker sequences with the golden ratio and Roberts' R sequences, and the three ways a setup fails: across dimensions, across pixels and across frames.

The pipeline is that of `utils/taau-explainer` (bhouston/three.js#329): the narration is `script.json`, each of its segments has a module in `diagrams/` that draws SVG, places captured clips and times both against the words of the voiceover, and `tools/edit.js` generates a [HyperFrames](https://www.npmjs.com/package/hyperframes) project from them. Nothing is timed by hand.

- [docs/diagrams.md](docs/diagrams.md): how to write a diagram.
- `shared/noise.js`: every noise of the video on the CPU, so a diagram draws computed points, not sketched ones. `node shared/noise.js` checks it.

Nothing a tool writes lands in the repository. Audio, clips, generated projects, stills and videos go to the output root, `~/Coding/OpenSource/three.js-explainers/noise` by default; set `NOISE_EXPLAINER_OUT` to change it.

```sh
cd utils/noise-explainer && npm install

node tools/build.js --draft     # 960 × 540, 15 frames per second: <output root>/out/draft.mp4
node tools/build.js             # 1920 × 1080, 30 frames per second: <output root>/out/final.mp4
node tools/preview.js gold-2 --cues "largest gap|three gap"   # stills of one segment
```

It needs Node 22, `ffmpeg`, Google Chrome (clips are captured on the real GPU), and `whisper-cli` with `ggml-base.en.bin` in `<output root>/models/`. With `ELEVENLABS_API_KEY` in `.env` of the output root or the folder above it, `tools/vo.js` records the narration.

## Builds

The clips compare two noise setups of three.js, each before and after its fix. `tools/builds.sh` makes the four checkouts as detached worktrees below `NOISE_EXPLAINER_BUILDS` (`~/Coding/.worktrees/noise-explainer-builds`), from the remote `bhouston` (github.com/bhouston/three.js) of a three.js clone:

| Build | three.js | Noise |
| --- | --- | --- |
| `ssr-before` | the merge-base of `ssr-after` and `dev` | Reflections: one lattice value per pixel feeds all four dimensions, in a 32 × 32 tile. |
| `ssr-after` | `06f8d086c330`, branch `ssr-noise-axes` | Reflections: a pcg4d hash per pixel and dimension. |
| `ao-before` | the merge-base of `ao-after` and `dev` | Ambient occlusion and global illumination: slice rotation and step offset from tables of 6 and 4 indexed by the frame, a cycle of 12. |
| `ao-after` | `6ebdd17dc172`, branch `gtao-noise-axes` | Both advance with the R2 sequence. |

```sh
utils/noise-explainer/tools/builds.sh        # from the root of a three.js clone
```

`tools/capture.js` serves these folders and `page/` itself, and the page imports three.js from `src/`, so a build needs no `npm install` and no dev server.

## Clips

`page/scene.html` shows the raw output of one effect, before any denoiser, wired as its example is:

| | |
| --- | --- |
| `?build=` | A folder of the builds. |
| `?scene=` | `ssr` (stochastic reflections of `webgpu_postprocessing_ssr_animation`, output "SSR"), `gtao` (`webgpu_postprocessing_ao`, GTAO with temporal filtering, "aoOnly") or `ssgi` (`webgpu_postprocessing_ssgi`, output "GI"). |
| `?view=` | `raw`: every shown frame is one frame of the effect. `mean`: the mean of `?frames=16` new frames. `running`: the mean of the first `count` frames since it last restarted. |
| `?frame=` | The height of the 16:9 frame the effect renders at. |
| `?res=270` | The height of the part of it that is shown. It is enlarged to the window without filtering, by a whole factor: 2× in a draft and 4× in the final video, the same pixels in both. |

The page renders only through `window.__explainer.step()`, with the camera and the scene still, so a mean over frames is valid. A mean is taken of the linear output in a float32 target, and tone mapping and the sRGB transfer follow it. A shot of `shots.js` is that query, a number of frames, and tracks: `crop` (the left and top of the part that is shown, in pixels of the frame), `count` (the frames in a running mean; it restarts where `count` falls), `camera` and `time`. Shots that are wiped against each other differ only in their build.

| Shots | Shown in | |
| --- | --- | --- |
| `ssr-raw-before`, `ssr-raw-after` | `thumb`, `open-1`, `pix-4`, left | One frame of the reflections at 1920 × 1080, around the reflection of the red sphere. |
| `ssr-mean-before`, `ssr-mean-after` | the same, right | 16 new frames averaged, for every frame of the clip. |
| `gtao-before`, `gtao-after` | `time-3`, left | The running mean of the ambient occlusion at 960 × 540, with the camera close on the torus knot. It takes 10 frames per second and restarts every 8.5 seconds. |
| `ssgi-before`, `ssgi-after` | `time-3`, right | The same of the global illumination at 960 × 540, around the tall box. |

```sh
node tools/capture.js --draft                             # every shot that is stale, to <output root>/clips/draft/
node tools/capture.js gtao-before --draft --still 189     # one frame of a shot, to <output root>/stills/
```

A clip is captured again when its shot, the page, or `RNoise.js`, `SSRNode.js`, `GTAONode.js` or `SSGINode.js` of its build changed.
