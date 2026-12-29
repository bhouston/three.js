# Clipmaps Are Awesome

This four-minute film adapts Ben Houston’s script. It uses the narration tools, Sponza capture page and blueprint style from [the radiance explainer](https://github.com/bhouston/three.js/pull/416). The edit uses Canvas 2D and FFmpeg. All generated media stays outside this checkout.

## Rebuild

The original render used macOS, Chrome on Apple WebGPU, Node 26, FFmpeg, whisper-cli and the ggml-base.en.bin model. Install the model at the path below or set WHISPER_MODEL. Fonts are DIN Condensed, Menlo and Arial. Chrome needs network access for the Khronos Sponza assets.

These commands assume a remote named bhouston pointing to bhouston/three.js. Run from the repository root and reuse any existing worktrees at the listed revisions. The last checkout combines #424 with the virtual shadow branch used by #416.

```sh
W="$HOME/Coding/.worktrees"
export REF="$W/radiance-explainer/utils/radiance-explainer"
export OUT="$HOME/Coding/OpenSource/three.js-explainers/clipmaps"
export WHISPER_MODEL="$OUT/../radiance/models/ggml-base.en.bin"
git-dedup fetch bhouston radiance-explainer vxgi-clipmap-continuous virtual-sun-penumbra split-radiance-cascades-voxel-clipmap
git-dedup worktree add --detach "$W/radiance-explainer" 27b4dd36f7a535ec39ef559af6b8b7cb51a0c9a5
git-dedup worktree add --detach "$W/voxel-clipmap" 599a6895bef01af9401fd403bb0a4ba1f6c6a6d9
git-dedup worktree add --detach "$W/virtual-sun-penumbra" 1d2747447816fa46161e1e1615ab2bd7372be995
git-dedup worktree add --detach "$W/radiance-explainer-builds/cascades" 1305fdce23db
git-dedup -C "$W/radiance-explainer-builds/cascades" merge --no-edit 51dc64d0d13087b97620094f2a6f8a7f34c5d236
npm ci --prefix "$REF"
cd utils/clipmaps-explainer
npm ci
sh voice.sh
node capture.js
node probes.js
node edit.js
```

The voice step uses #416’s ElevenLabs voice and reads ELEVENLABS_API_KEY from the environment, the output directory’s .env or its parent’s .env. Generating new lines consumes credits. With no key configured, use `sh voice.sh --say` for macOS speech. Use a separate OUT for each voice provider because the inherited cache keys do not distinguish providers. Each segment gets a WAV and word timing file. Keep those to reproduce the exact take.

The outputs are `$OUT/clipmaps.mp4` (1280 × 720, 24 fps, captions burned in) and `$OUT/clipmaps.srt`. Edit the narration in script.json and its phrase cues in scenes.js together. After the first full build, `node edit.js wrap rate` updates just those sections and rejoins the film. Rebuild all sections after changing the order.

## What the pictures show

- The memory comparison uses decimal units and four bytes per cell. The ratio is 2048³ / (5 × 128³) = 819.2. The grids have the same finest spacing and total span. Distant cells are larger. Slab counts assume an axis-aligned walk through a static world and exclude lighting updates.
- The map, clipped windows, moving grids, thin wall and cone are schematic. The terrain is a procedural perspective height field in bands of increasing spacing. The particle cross section integrates ballistic motion and damped impacts against a plane with a known signed distance. Neither scene benchmarks a Three.js implementation.
- capture.js takes matched stills from [continuous VXGI](https://github.com/bhouston/three.js/pull/421) on [VoxelClipmap](https://github.com/bhouston/three.js/pull/420). Direct lighting is compared with the complete indirect result including sky illumination.
- The street uses [the sun filter](https://github.com/bhouston/three.js/pull/436) at zero and 0.014 radians. The latter exaggerates the effect for visibility. Blocker distance varies along the street lamp. The wipe changes angular radius while the lamp stays fixed.
- probes.js uses [split radiance cascades](https://github.com/bhouston/three.js/pull/424). The colours identify probe cells. The voxel clipmap supplies scene data for tracing. The camera pushes and wipes in the edit use the captured stills.

## Reading

[Tanner, Migdal and Jones on clipped mipmaps](https://www.graphicon.ru/oldgr/library/siggraph/98/papers/tanner/tanner.pdf) · [Geometry clipmaps](https://hhoppe.com/proj/geomclipmap/) · [Voxel GI](https://cgvr.cs.uni-bremen.de/theses/finishedtheses/VoxelConeTracing/S4552-rt-voxel-based-global-illumination-gpus.pdf) · [Particle collisions](https://forums.unrealengine.com/t/engine-features-preview-5-29-2015/31270) · [Virtual shadow maps](https://dev.epicgames.com/documentation/unreal-engine/virtual-shadow-maps-in-unreal-engine) · [Split radiance cascades](https://arxiv.org/abs/2607.20384)
