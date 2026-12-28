# Clipmaps Are Awesome

This is version 3 of Ben Houston’s explainer. [Version 2](https://github.com/bhouston/three.js/pull/438) keeps its own edit and media directory. The new cut begins with a thumbnail-ready frame and explains why game engines use clipmaps. Seven chapter cards show the full sequence and highlight the current question. The narration runs at 1.2× with extra time after each conclusion.

## Rebuild

The render used macOS, Node 26, Chrome on Apple M3, FFmpeg, whisper-cli and ggml-base.en.bin. Fonts are DIN Condensed, Menlo and Arial. Use the bhouston remote for bhouston/three.js. Run from the repository root of this branch. Skip worktrees already present at these revisions.

```sh
W="$HOME/Coding/.worktrees"
export REF="$W/radiance-explainer/utils/radiance-explainer"
export OUT="$HOME/Coding/OpenSource/three.js-explainers/clipmaps-v3"
export WHISPER_MODEL="$OUT/../radiance/models/ggml-base.en.bin"
git-dedup fetch bhouston radiance-explainer vxgi-clipmap-continuous virtual-sun-penumbra split-radiance-cascades-voxel-clipmap
git-dedup worktree add --detach "$W/radiance-explainer" 27b4dd36f7a535ec39ef559af6b8b7cb51a0c9a5
git-dedup worktree add --detach "$W/clipmaps-v3-gi" 599a6895bef01af9401fd403bb0a4ba1f6c6a6d9
git-dedup worktree add --detach "$W/virtual-sun-penumbra" 1d2747447816fa46161e1e1615ab2bd7372be995
git-dedup -C "$W/clipmaps-v3-gi" merge --no-edit 1d2747447816fa46161e1e1615ab2bd7372be995
git-dedup worktree add --detach "$W/split-radiance-cascades-voxel-clipmap" 1305fdce23db41ad717b1369621ea1b6bb0b2925
cd utils/clipmaps-explainer
npm ci
sh voice.sh
for shot in terrain overhead particles street sun gi split
do
    node capture.js "$shot" || exit 1
done
node edit.js
node poster.js
```

The gallery checkout combines #421 with the virtual shadow maps and filter from #436. It is a separate capture checkout. To reuse version 2's unchanged shots, copy terrain, overhead, particles, street, sun and split from its shots folder into `$OUT/shots` and run only `node capture.js gi` for the capture step.

The voice step reuses [#416](https://github.com/bhouston/three.js/pull/416). It reads ELEVENLABS_API_KEY from the environment, the output directory’s .env or its parent’s .env. Recording lines consumes credits. Without a key use `sh voice.sh --say` for macOS speech. Choose a separate OUT for each provider because the inherited cache keys do not distinguish providers. Keep the audio directory to reproduce the exact takes.

The outputs under OUT include `clipmaps.mp4` (1920 × 1080 at 30 fps with chapters and selectable English captions), `clipmaps.srt`, `chapters.txt` for YouTube and `thumbnail.jpg` extracted from the first frame. Preview four camera positions with `node capture.js gi preview`. The preview jumps between positions, so temporal effects can differ from the continuous take. Edit the words in script.json together with the cues in scenes.js. After the first full edit, `node edit.js title gi end` rebuilds the segments using the gallery’s cone tracing shot and rejoins the film. Check the montage cuts when changing the narration.

## What the pictures show

- The comparison uses four bytes per voxel and decimal units. The ratio is 2048³ / (5 × 128³) = 819.2. Both layouts span 204.8 metres with 10 cm cells nearby. The outer grids sacrifice distant resolution. The slice update count assumes an axis-aligned walk in a static world.
- terrain.js builds six triangle rings around a moving camera. They share a snapped origin to simplify the seams. The shader samples a procedural height function. The terrain illustrates spacing rather than measuring memory use or incremental texture uploads.
- gallery.js creates the same skylit room in [continuous VXGI](https://github.com/bhouston/three.js/pull/421) and [split radiance cascades](https://github.com/bhouston/three.js/pull/424). The harness replaces the example asset loaders before execution. Both use [VoxelClipmap](https://github.com/bhouston/three.js/pull/420). The VXGI shot adds sky and bounced light together. For visible surfaces it uses the virtual sun filter with a radius of 0.012 radians. A matching sun supplies a regular depth texture during the voxel lighting update. The two suns are never visible together. The separate split cascade shot retains its original lighting. The probe colours in the second shot show spatial grouping.
- particles.js samples two nested distance grids for collisions with the bowl and obstacles. The camera turns away while the field remains stationary. Bead pairs use spatial bins and a separate impulse solver.
- The street and drone shots use [#436](https://github.com/bhouston/three.js/pull/436). The drone rises under a fixed sun with an exaggerated angular radius of 0.018 radians. The page diagram is schematic.

## Reading

[Tanner, Migdal and Jones on clipped mipmaps](https://www.graphicon.ru/oldgr/library/siggraph/98/papers/tanner/tanner.pdf) · [Geometry clipmaps](https://hhoppe.com/proj/geomclipmap/) · [Voxel GI](https://cgvr.cs.uni-bremen.de/theses/finishedtheses/VoxelConeTracing/S4552-rt-voxel-based-global-illumination-gpus.pdf) · [Particle collisions](https://forums.unrealengine.com/t/engine-features-preview-5-29-2015/31270) · [Virtual shadow maps](https://dev.epicgames.com/documentation/unreal-engine/virtual-shadow-maps-in-unreal-engine) · [Split radiance cascades](https://arxiv.org/abs/2607.20384)
