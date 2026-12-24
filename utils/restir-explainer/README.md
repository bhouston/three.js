# Explainer video: real-time ray traced global illumination with ReSTIR

The sources of a video, about nine and a half minutes long, for beginner to intermediate graphics programmers. It has five parts: why bounced light is noisy, choosing a good sample (resampled importance sampling, reservoirs), reusing samples over time and across space, what keeps the result right (Jacobian, visibility, the cap on the count), and the whole frame (radiance cache, denoiser, limits).

The footage is `examples/webgpu_lights_restir.html`, rendered from the checkout this folder is in.

- `script.json`: the narration. Each of its segments has a module in `diagrams/` that draws it and times it against the spoken words; see [docs/diagrams.md](docs/diagrams.md).
- `shots.js`: the captured clips. `page/` runs the example frame by frame, and `page/patches.js` lists every change made to its files while they are served: switches for the light paths, two debug views, and one more scene. The files on disk stay as they are.
- `shared/flat.js`: ReSTIR GI in a two-dimensional room, so that rays, reservoirs and rows of pixels in the diagrams are computed. `node shared/flat.js` checks it against the integral, and `node shared/flat.js --curves` writes the averages in `shared/curves.json`.
- `tools/edit.js`: generates a [HyperFrames](https://www.npmjs.com/package/hyperframes) project from all of these.

```sh
npm install
node tools/build.js --draft     # 960 × 540, 30 frames per second: <output root>/out/draft.mp4
node tools/build.js             # 1920 × 1080: <output root>/out/final.mp4
node tools/capture.js s-both --draft --still 60              # one frame of a shot
node tools/preview.js cap-1 --cues "one new ray"             # stills of one segment
```

It needs Node 22, `ffmpeg`, Google Chrome with a real GPU, and `whisper-cli` with `ggml-base.en.bin` in `<output root>/models/`. The output root is `~/Coding/OpenSource/three.js-explainers/restir`; set `RESTIR_EXPLAINER_OUT` to change it. With `ELEVENLABS_API_KEY` in `.env` there or one folder above, `tools/vo.js` records the narration.

## Clips

| Shots | |
| --- | --- |
| `s-*` | The sunlit room of the diagrams (`__createSunRoom()` in `page/driver.js`): one window, and one bright patch on a wall that lights everything else. |
| `c-*`, `l-*`, `tunnel`, `lanterns`, `room` | Scenes of the example. |

The raw clips of the sunlit room show the bounced light at one ray per pixel, before the denoiser. Their reuse is stronger than the defaults of the example: 5 neighbors within 30 pixels and a cap of 20, closer to the paper.

## Sources

- Talbot, Cline and Egbert, "Importance Resampling for Global Illumination", 2005.
- Bitterli et al., "Spatiotemporal reservoir resampling for real-time ray tracing with dynamic direct lighting", SIGGRAPH 2020.
- Ouyang et al., "ReSTIR GI: Path Resampling for Real-Time Path Tracing", HPG 2021. The error reductions that the narration gives are from its results.
- Wyman et al., "A Gentle Introduction to ReSTIR", SIGGRAPH 2023 course.
- [ReSTIR GI in Cyberpunk 2077](https://wccftech.com/cyberpunk-2077-2-1-patch-path-tracing-improvements/), patch 2.1.
