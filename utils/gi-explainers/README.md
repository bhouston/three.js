# three.js GI explainer videos

Sources of explainer videos about real-time GI methods. This branch holds **surface-cache**, about the method behind Unity's Surface Cache GI, shown with `webgpu_surface_sponza.html`. The pipeline comes from https://github.com/bhouston/three.js/pull/275, which holds **surfels**, **cards** and **VXGI**. The production plan (arc, Sponza shot list A–E, sun states, example contract) is in [docs/overview.md](docs/overview.md). How to use the pipeline is in [docs/pipeline.md](docs/pipeline.md).

## Decisions that differ from docs/overview.md

- **HyperFrames** (`npx hyperframes`, Apache-2.0, HTML + GSAP) is the one video toolkit. It replaces Motion Canvas for the 2D diagrams and does the edit: clips, labels, captions, diagrams and audio are all layers of a HyperFrames composition.
- **Shot JSON** replaces Theatre.js. Camera and sun keyframes are plain JSON.
- **Puppeteer with the system Google Chrome** replaces Playwright, because it gives a real Metal WebGPU adapter. The capture tool checks `GPUAdapter.info` and refuses a software adapter.
- **Voiceover** from ElevenLabs, one file per script segment, or a scratch one from macOS `say` when there is no API key.
- **The wipe is done in the edit**, between two clips captured from the same shot, so the contract has no `compare`.
- **Each video runs under 5 minutes.** Pace is brisk: one idea per beat, cut anything that restates, and let the arc's ten beats shrink or merge so the technique's distinctive ideas get the time.
- **The edit is generated**: there is no per-video `composition/`. `tools/edit.js` writes the HyperFrames project from `script.json`, the measured voiceover and the clips.

## Where things live

- **Sources** are here, in `utils/gi-explainers/`: the tools, `shared/`, and each video's `script.json`, `shots/` and `diagrams/`. The capture contract and the debug views are in the examples: `examples/jsm/lighting/GIExplainer.js` and the `webgpu_*_sponza.html` pages.
- **Work products** are never checked in. Clips, audio, generated edits and rendered videos go to the output root, `~/Coding/OpenSource/three.js-explainers/<video>/` by default. Set `GI_EXPLAINERS_OUT` to change it.

| Stage | Input (edit this, here) | Output (below the output root) |
| --- | --- | --- |
| Script | `<video>/script.json` | — |
| Voiceover | the text of a segment | `<video>/audio/<segment>.wav`, `durations.json` |
| 3D capture | `<video>/shots/<clip>.json` | `<video>/clips/<draft\|final>/<clip>.mp4` and `<clip>.anchors.json` |
| Diagrams | `<video>/diagrams/<name>.html` | copied into the edit |
| Edit | all of the above | `<video>/edit/<draft\|final>/` (HyperFrames project), `<video>/out/draft.mp4` (960×540), `<video>/out/final.mp4` (1920×1080, 30 fps) |

Each stage runs again only when its inputs changed. Changing a caption renders the edit again. Changing one shot captures one clip again.

## Layout

```
README.md  package.json
docs/      overview.md (production plan), pipeline.md (how to use all this)
tools/     build.js  capture.js  still.js  vo.js  edit.js  lib.js
shared/    explainer.css (the look)  components.js (title, agenda, brand, section, label, caption, callout, wipe, diagram)
surface-cache/
           script.json  shots/  diagrams/
```

## How to run

```sh
# once
cd utils/gi-explainers && npm install

# the dev server, from the root of the worktree. Put the URL it prints into the output root
npm run dev
echo http://localhost:8080/ > ~/Coding/OpenSource/three.js-explainers/.dev-url

# everything for one video: voiceover, stale clips, edit, render
node tools/build.js surface-cache --draft     # 960×540, out/draft.mp4
node tools/build.js surface-cache             # 1920×1080, out/final.mp4

# one stage
node tools/vo.js surface-cache
node tools/capture.js surface-cache/shots/open.json --draft
node tools/still.js webgpu_surface_sponza --shot C --sun low --view irradiance --draft
node tools/edit.js surface-cache --draft && npx hyperframes preview ~/Coding/OpenSource/three.js-explainers/surface-cache/edit/draft
```

## Topics each video must cover, beyond the shared arc

The shared arc is a skeleton, not a quota. Each technique has ideas found nowhere else, and those are what the video is for: read the method's code, find what is distinctive about it, and give those ideas the most screen time and the best visualizations. Show the mechanism working on real data from the running example, not a generic illustration of it. Add a dedicated debug view or diagram wherever it makes the point clearer.

- **All three: noise.** Where the noise comes from and each thing that removes it: ray budgets, ray guiding, accumulation and history length, the reduced-resolution trace, temporal reprojection, joint bilateral upsample.
- **Surfels:** placement (the per-tile spawn at the least covered pixel, spawning at ray hits, recycling) and updates (rays shared in proportion to noise, the 8 × 8 guiding map and borrowing a neighbor's, the 256-frame average then the multi-scale mean estimator, the optional depth-moment visibility).
- **Cards:** how triangles become cards and an atlas, the texel update schedule and adaptive history, the screen probes and their second probe on edges, and ray guiding wherever the code has it.
- **Surface cache:** the address (cascade, cell and direction bin), allocation and the pool, bounce patches, light sampling, the variance-guided average, the screen resolve, and the comparison with surfels and cards.
- **VXGI:** the camera-centered clipmap cascades (six levels of 64³, toroidal addressing, only the entering slabs re-voxelized, coarse levels taking turns), how a cone picks and blends levels, and why cones are noise-free but leak.
