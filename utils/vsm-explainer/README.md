# Virtual Shadow Maps

A narrated 1080p30 explainer for ben3d.ca. The [three.js street example](https://github.com/bhouston/three.js/blob/7d3210de28ae9e836c0d87b474068bd623e3beb1/examples/webgpu_shadowmap_virtual.html) supplies the WebGPU footage. A Canvas compositor and FFmpeg combine the footage with animated diagrams, narration and captions.

## Rebuild

Run from `utils/vsm-explainer` with the repository's root dependencies installed for Puppeteer. The street example lives in a separate three.js worktree pinned to the revision below. Capture uses Chrome on an Apple GPU. Install Node, FFmpeg and whisper-cli first. Generated files go under `~/Coding/OpenSource/three.js-explainers/virtual-shadow-maps`. The voice tool reads ELEVENLABS_API_KEY from the environment or a local .env in the output folder or its parent. Unchanged recordings are reused. Place the Whisper base English model at the path below or adjust WHISPER_MODEL. Set VSM_EXPLAINER_OUT to override the output directory.

```sh
export VSM_EXAMPLE_ROOT="$HOME/Coding/.worktrees/vsm-film"
# Skip these two commands if the pinned checkout already exists.
git-dedup fetch https://github.com/bhouston/three.js.git 7d3210de28ae9e836c0d87b474068bd623e3beb1
git-dedup worktree add --detach "$VSM_EXAMPLE_ROOT" 7d3210de28ae9e836c0d87b474068bd623e3beb1

npm ci
node city/capture.mjs --movie
node city/capture.mjs --state
node city/capture.mjs --helper
node city/capture.mjs --roof
node city/capture.mjs --timing
WHISPER_MODEL="$HOME/Coding/OpenSource/three.js-explainers/models/ggml-base.en.bin" node tools/vo.js
node city/capture.mjs --travel
node city/capture.mjs --outro
node render.js --preview
node render.js
```

Edit script.json for narration, then repeat the voice and render steps. The street drive and closing shot use the recorded durations. Repeat the corresponding capture after changing either segment. After a script change, check the phrase breaks and cue words in render.js and virtual.js. The voice plays at 1.25×. The opening agenda shows all five chapter titles together during a short overview. A silent agenda card precedes chapters two to five. Preview writes three stills per segment and one per agenda card. The full render writes out/virtual-shadow-maps-v16.mp4 and out/virtual-shadow-maps-v16.srt. Captions are already on screen.

## Review points

| Time | Topic |
| --- | --- |
| 0:00 | What virtual shadow maps fix |
| 0:13 | Overview |
| 0:19 | The sidewalk and the light's view |
| 0:43 | A thin shadow falling between samples |
| 0:55 | One 4K × 4K sun map |
| 1:05 | Three schematic slices, then the demo's four 2K × 2K cascades |
| 1:19 | Camera slices and overlapping light-space bounds using CSMHelper |
| 1:52 | Early research and Unreal Engine 5 |
| 2:08 | Tiles, page requests and the page table |
| 2:49 | Page boundaries, sun levels and the shared pool |
| 3:11 | Traveling down the street with Page Updates |
| 3:23 | The moving drone with a stationary camera |
| 3:30 | Simultaneous railing and rooftop spire wipes |
| 3:41 | Basic filter frame times with a stationary camera |
| 3:50 | Estimated shadow allocations for sunlight and five spotlights |
| 4:06 | Why virtual shadow maps make a useful starting point |

In the street example, choose **Debug → Overlay → Page Updates**. Blue indicates fine pages and purple indicates coarse pages. A gold flash fades over six frames after a page is drawn. The camera advances at 3.1 world units per second. For the drone shot, **Page State** shows redrawn pages in red and cached pages in green.

[Unreal Engine 5 uses virtual shadow maps by default in new projects](https://dev.epicgames.com/documentation/unreal-engine/virtual-shadow-maps-in-unreal-engine?application_version=5.9). The closing recommendation for three.js reflects the presenter’s preference.

The helper view freezes the four cascade planes and shadow camera boxes from `CSMHelper` before drawing the street from above and from the sun. The colored overlays project those bounds onto the two views. The demo uses practical splits and leaves fading disabled. The rooftop shot uses the existing spires on the building at z = 10. The sun stays fixed at 16:36 on the example clock. A 2.4-second camera move follows the spires down to the roof. Both methods use the same viewpoint for each wipe. The railing and roof switch together on “Now switch”.

The visual quality comparisons use PCF filtering at full resolution. The street pan and page-state view are moving WebGPU captures. The close-ups use matched stills with editorial zooms and wipes. One 16K × 16K virtual level has 128 × 128 pages with 128 × 128 depth samples per page. All lights and levels share 1K slots in a 4K × 4K atlas.

## Measurement notes

Run `node city/capture.mjs --benchmark` separately from capture and encoding. Chrome runs with vsync and the frame limit disabled. Both methods render the complete scene with the Basic filter, the default stationary camera and TAAU at 1080p and 100% scale. The debug overlay is disconnected so it cannot allocate virtual resources in the cascaded run.

Each method runs three times in a fresh page, with a 2.5-second warm-up and at least five seconds of sustained rendering per run. The tool advances the renderer for every frame and drains the GPU queue before switching methods. Divide the sum of elapsed milliseconds by the sum of completed frames for each method in `benchmark.json`. The recorded Apple M3 results are 4.66 ms for cascades and 4.15 ms for virtual shadows. These scene-specific values are in script.json and render.js.

The memory graphic estimates shadow allocations at four bytes per depth sample. For consistency with the power-of-two texture sizes, the video uses MB for 1,048,576 bytes. Four 2K × 2K cascades take 64 MB and five 1K × 1K lamp maps add 20 MB. The shared atlas takes 64 MB, the static caster cache takes 16 MB and the page table, marks and readback buffers take 4.25 MB. The resulting totals are 84 MB and 88.25 MB. The depth and normal prepass is excluded from the memory comparison and included in frame time.

## Reading

- [Parallel-Split Shadow Maps on Programmable GPUs](https://developer.nvidia.com/gpugems/gpugems3/part-ii-light-and-shadows/chapter-10-parallel-split-shadow-maps-programmable-gpus)
- [Adaptive Shadow Maps, Fernando et al., 2001](https://doi.org/10.1145/383259.383302)
- [Fitted Virtual Shadow Maps, Giegl and Wimmer, 2007](https://www.cg.tuwien.ac.at/research/publications/2007/GIEGL-2007-FVS/)
- [Epic Games on virtual shadow maps in Fortnite](https://www.unrealengine.com/tech-blog/virtual-shadow-maps-in-fortnite-battle-royale-chapter-4)
