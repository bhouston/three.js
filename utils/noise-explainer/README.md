# Explainer video: sampling noise in real-time rendering

The sources of a video on the random numbers behind stochastic screen-space effects (ambient occlusion, global illumination, reflections): Monte Carlo integration, hash functions (pcg4d, Jarzynski and Olano 2020), interleaved gradient noise (Jimenez 2014), Kronecker sequences with the golden ratio and Roberts' R sequences.

It has five parts: Monte Carlo integration over time, what makes samples good (bias, variance, convergence, structure, and the three ways a setup fails), ideal sampling in theory (stratification, low-discrepancy sequences, Cranley–Patterson rotation, blue noise), the real-time versions of those on the web, and one effect that uses all of them.

The pipeline is that of `utils/taau-explainer` (bhouston/three.js#329): the narration is `script.json`, each of its segments has a module in `diagrams/` that draws SVG, places captured clips and times both against the words of the voiceover, and `tools/edit.js` generates a [HyperFrames](https://www.npmjs.com/package/hyperframes) project from them. Nothing is timed by hand.

- [docs/diagrams.md](docs/diagrams.md): how to write a diagram.
- `shared/noise.js`: procedural noise on the CPU, so a diagram draws computed points, not sketched ones. `node shared/noise.js` checks it.

Nothing a tool writes lands in the repository. Audio, clips, generated projects, stills and videos go to the output root, `~/Coding/OpenSource/three.js-explainers/noise` by default; set `NOISE_EXPLAINER_OUT` to change it.

```sh
utils/noise-explainer/tools/builds.sh        # prepare the checkouts and FAST atlases once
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
| `rtssgi-before` | `231c45210702`, the parent of `rtssgi-after` | Ray traced global illumination: one interleaved gradient noise, scrolled, feeds the radius, the azimuth and the march offset. |
| `rtssgi-after` | `4f710bafb694`, branch `rtssgi-shifted-r3` | One R3 point per ray, shifted by three hashed offsets of the pixel. |
| `ao-before` | the merge-base of `ao-after` and `dev` | Ambient occlusion and global illumination: slice rotation and step offset from tables of 6 and 4 indexed by the frame, a cycle of 12. |
| `ao-after` | `6ebdd17dc172`, branch `gtao-noise-axes` | Both advance with the R2 sequence. |

```sh
utils/noise-explainer/tools/builds.sh        # from the root of a three.js clone
```

`tools/capture.js` serves these folders and `page/` itself, and the page imports three.js from `src/`, so a build needs no `npm install` and no dev server.

## Sampling experiments

The setup script extracts the [FAST atlases and license](https://github.com/bhouston/three.js/tree/98781c8152e5edef408d9e42c4f2aa7667eab7b7/examples/textures/noises/fast) into `<output root>/fast/`. The two PNGs total 6.05 MB. [The original comparison](https://github.com/mrdoob/three.js/pull/35244) and [the follow-up](https://github.com/mrdoob/three.js/pull/35429) explain the download and generation costs for these particular assets.

- `bias` estimates the area of a quadrant in 96 trials. Reusing one coordinate for both axes changes the expected hit rate from 25% to 50%.
- `quad` shows the four angle and distance ranks from [the SSGI analysis](https://github.com/bhouston/three.js/pull/346#issuecomment-7793762834). The common shift preserves one sample per quarter on each axis. The scalar tests use the first axis.
- `spec-1`, `blue-1` and `spectrum` share one module: the measure on white noise and a lattice, white against blue noise, and every sampler. It shows the first cosine harmonic of a sample and its 128×128 power spectrum. It removes the spatial mean, applies a separable Hann window and averages power over 16 frames. All plots use the same log mapping relative to mean power. IGN scrolls here to test whether its peaks move.
- `sphere` and `curves` share a deterministic one-bit threshold experiment in `diagrams/_experiment.js`. Each pixel contributes once per frame. Both the running mean and analytic intensity receive the same separable [1, 2, 1] blur before computing RMSE over all 128×128 pixels. The residual display multiplies signed differences by eight around mid-gray. The graph samples powers of two through 1,024. The hash and fresh draws share frame one. IGN, hash and block shifts remain fixed as R1 advances.
- `end-1` compares both FAST volumes and a single spatial slice advanced with R1. The volumes follow the original red-channel addressing and shift by (37, 71) every 32 frames. The test uses a running mean. The temporal mask was optimized for exponential history with weight 0.1, so rankings can change with reconstruction.

## Clips

`page/scene.html` shows the raw output of one effect, before any denoiser, wired as its example is:

| | |
| --- | --- |
| `?build=` | A folder of the builds. |
| `?scene=` | `rtssgi` (`webgpu_postprocessing_ssgi`, method "Ray traced", output "Raw GI"), `ssr` (stochastic reflections of `webgpu_postprocessing_ssr_animation`, output "SSR"), `gtao` (`webgpu_postprocessing_ao`, GTAO with temporal filtering, "aoOnly") or `ssgi` (`webgpu_postprocessing_ssgi`, output "GI"). |
| `?view=` | `raw`: every shown frame is one frame of the effect. `mean`: the mean of `?frames=16` new frames. `running`: the mean of the first `count` frames since it last restarted. |
| `?frame=` | The height of the 16:9 frame the effect renders at. |
| `?res=270` | The height of the part of it that is shown. It is enlarged to the window without filtering, by a whole factor: 2× in a draft and 4× in the final video, the same pixels in both. |

The page renders only through `window.__explainer.step()`, with the camera and the scene still, so a mean over frames is valid. A mean is taken of the linear output in a float32 target, and tone mapping and the sRGB transfer follow it. A shot of `shots.js` is that query, a number of frames, and tracks: `crop` (the left and top of the part that is shown, in pixels of the frame), `count` (the frames in a running mean; it restarts where `count` falls), `camera` and `time`. Shots that are wiped against each other differ only in their build.

| Shots | Shown in | |
| --- | --- | --- |
| `rtgi-raw-before`, `rtgi-raw-after` | `thumb`, `open-1`, `case-2`, left | One frame of the raw rays at 960 × 540, around the tall box. |
| `rtgi-mean-before`, `rtgi-mean-after` | the same, right | Their running mean: 10 frames per second, restarting every 8.5 seconds. |
| `gtao-before`, `gtao-after` | `time-3`, left | The running mean of the ambient occlusion at 960 × 540, with the camera close on the torus knot. It takes 10 frames per second and restarts every 8.5 seconds. |
| `ssgi-before`, `ssgi-after` | `time-3`, right | The same of the global illumination at 960 × 540, around the tall box. |

```sh
node tools/capture.js --draft                             # every shot that is stale, to <output root>/clips/draft/
node tools/capture.js gtao-before --draft --still 189     # one frame of a shot, to <output root>/stills/
```

A clip is captured again when its shot, the page, or `RNoise.js`, `SSRNode.js`, `GTAONode.js`, `SSGINode.js` or `RTSSGINode.js` of its build changed.
