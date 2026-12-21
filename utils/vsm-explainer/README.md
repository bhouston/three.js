# Virtual Shadow Maps

A narrated 1080p30 draft for ben3d.ca. The shots use [three.js PR #36080](https://github.com/mrdoob/three.js/pull/36080) at `87429015bbd7e6754b638961ab600363db739876`. The voice, word alignment, palette, chapter cards, typography and captions follow [the sampling noise explainer](https://github.com/bhouston/three.js/pull/340). A Canvas compositor and FFmpeg render the edit.

## Rebuild

Run from `utils/vsm-explainer` with the repository's root dependencies installed for Puppeteer. The street example lives in a separate checkout of PR #36080. Capture uses Chrome on an Apple GPU. Install Node, FFmpeg and whisper-cli first. Generated files go under `~/Coding/OpenSource/three.js-explainers/virtual-shadow-maps`. The voice tool reads ELEVENLABS_API_KEY from the environment or a local .env in the output folder or its parent. Unchanged recordings are reused. Place the Whisper base English model at the path below or adjust WHISPER_MODEL. Set VSM_EXPLAINER_OUT to override the output directory.

```sh
export VSM_EXAMPLE_ROOT="$HOME/Coding/.worktrees/vsm-film"
# Skip these two commands if the pinned checkout already exists.
git-dedup fetch https://github.com/mrdoob/three.js.git pull/36080/head
git-dedup worktree add --detach "$VSM_EXAMPLE_ROOT" 87429015bbd7e6754b638961ab600363db739876

npm ci
node city/capture.mjs --movie
node city/capture.mjs --state
node city/capture.mjs --helper
node city/capture.mjs --roof
node city/capture.mjs --timing
WHISPER_MODEL="$HOME/Coding/OpenSource/three.js-explainers/models/ggml-base.en.bin" node tools/vo.js
node render.js --preview
node render.js
```

Edit script.json for narration, then repeat the voice and render steps. After a script change, check the phrase breaks and cue words in render.js and virtual.js. The voice plays at 1.25×. The opening agenda shows all five chapter titles together during a short overview. A silent agenda card precedes chapters two to five. Preview writes three stills per segment and one per agenda card. The full render writes out/virtual-shadow-maps-v7.mp4 and out/virtual-shadow-maps-v7.srt. Captions are already on screen.

## Review points

| Time | Topic |
| --- | --- |
| 0:00 | What virtual shadow maps fix |
| 0:15 | Overview |
| 0:21 | The sidewalk and the light's view |
| 0:45 | A thin shadow falling between samples |
| 0:57 | One 4096 × 4096 sun map |
| 1:07 | Three schematic slices, then the demo's four 2048 × 2048 cascades |
| 1:21 | Camera slices and overlapping light-space bounds using CSMHelper |
| 1:54 | Early research and Unreal Engine 5 |
| 2:10 | Tiles, page requests and the page table |
| 2:53 | Page boundaries, sun levels and the shared pool |
| 3:17 | Matched railing comparison |
| 3:28 | Basic filter frame times with a stationary camera |
| 3:42 | Wipe from four cascades to a virtual map on the same rooftop shadow, then the recap |

The helper view freezes the four cascade planes and shadow camera boxes from `CSMHelper` before drawing the street from above and from the sun. The colored overlays project those bounds onto the two views. The demo uses practical splits and leaves fading disabled. The rooftop shot uses the existing spires on the building at z = 10. The sun stays fixed at 16:36 on the example clock. Both methods use the same viewpoint for the wipe during “The payoff is detail.”

The timing card shows the default camera with auto-rotation disabled. It reports full frame times with the Basic filter on an Apple M3 at 1920 × 1080 with TAAU at 100% scale. The capture script only produces the background image. The visual quality comparisons use PCF filtering at full resolution. The street pan and page-state view are moving WebGPU captures. The close-ups use matched stills with editorial zooms and wipes. The diagram grids and page counts are simplified. One actual virtual level has 128 × 128 pages with 128 × 128 depth samples per page. All lights and levels share 4,096 slots. The quality comparison is not a performance benchmark.

## Reading

- [Parallel-Split Shadow Maps on Programmable GPUs](https://developer.nvidia.com/gpugems/gpugems3/part-ii-light-and-shadows/chapter-10-parallel-split-shadow-maps-programmable-gpus)
- [Adaptive Shadow Maps, Fernando et al., 2001](https://doi.org/10.1145/383259.383302)
- [Fitted Virtual Shadow Maps, Giegl and Wimmer, 2007](https://www.cg.tuwien.ac.at/research/publications/2007/GIEGL-2007-FVS/)
- [Epic Games on virtual shadow maps in Fortnite](https://www.unrealengine.com/tech-blog/virtual-shadow-maps-in-fortnite-battle-royale-chapter-4)
