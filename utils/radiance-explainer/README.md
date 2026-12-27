# Explainer video: radiance cascades and radiance sweeping

The sources of a video on three ways to compute diffuse global illumination in real time: radiance cascades (Sannikov 2023) with their holographic variant (Freeman, Sannikov and Margel 2025), radiance sweeping (McGhee's 2D technique in 3D, bhouston/three.js#409) and split radiance cascades (Freeman, Sannikov and Pitt-Francis 2026, bhouston/three.js#413).

It has five parts: what it costs to gather light from every direction, radiance cascades and holographic radiance cascades in two dimensions, radiance sweeping from one cell to a room, split radiance cascades in Sponza, and when to use which.

The pipeline is that of `utils/gi-explainers` (bhouston/three.js#275) as `utils/noise-explainer` (bhouston/three.js#340) developed it: the narration is `script.json`, each of its segments has a module in `diagrams/` that draws SVG, places captured clips and times both against the words of the voiceover, and `tools/edit.js` generates a [HyperFrames](https://www.npmjs.com/package/hyperframes) project from them. Nothing is timed by hand.

- [docs/diagrams.md](docs/diagrams.md): how to write a diagram.
- `shared/flat.js`: light in two dimensions, computed with rays, a plain grid of probes, radiance cascades, holographic radiance cascades and radiance sweeping. Every picture of light in the diagrams comes from it. `node shared/flat.js` checks each method against a reference.

Nothing a tool writes lands in the repository. Audio, clips, generated projects, stills and videos go to the output root, `~/Coding/OpenSource/three.js-explainers/radiance` by default; set `RADIANCE_EXPLAINER_OUT` to change it.

```sh
cd utils/radiance-explainer && npm install

node tools/build.js --draft     # 960 × 540, 15 frames per second: <output root>/out/draft.mp4
node tools/build.js             # 1920 × 1080, 30 frames per second: <output root>/out/final.mp4
node tools/preview.js sp-4 --cues "found it clear|gets the light"   # stills of one segment
```

It needs Node 22, `ffmpeg`, Google Chrome (clips are captured on the real GPU), and `whisper-cli` with `ggml-base.en.bin` in `<output root>/models/`. With `ELEVENLABS_API_KEY` in `.env` of the output root or the folder above it, `tools/vo.js` records the narration.

## Clips

The clips are the examples of the two pull requests, each from a checkout of its branch below `RADIANCE_EXPLAINER_BUILDS` (`~/Coding/.worktrees/radiance-explainer-builds`):

```sh
git worktree add --detach ~/Coding/.worktrees/radiance-explainer-builds/sweep bhouston/radiance-sweeping
git worktree add --detach ~/Coding/.worktrees/radiance-explainer-builds/split bhouston/split-radiance-cascades
```

`page/scene.html` runs the module of the example itself, imported from `src/`, and steps it frame by frame. If a line it patches is gone from the example, it throws. `shots.js` lists the shots: a build, a number of frames and tracks for the camera, the sun and what is shown. In Sponza, `cells` paints each surface with the cell of the probe it belongs to in one cascade.

```sh
node tools/capture.js                          # every shot that is stale, to <output root>/clips/
node tools/capture.js sponza-gi --still 100    # one frame of a shot, to <output root>/stills/
```

Clips are always captured at 1920 × 1080, because the rays of the split cascades follow the resolution.

## The 30 second cut

`short.json` is a second script: split radiance cascades alone, in 30 seconds. Its segments are the `short-*` modules of `diagrams/`. Its clips are the example of the voxel clipmap version (bhouston/three.js#424), from a third checkout that also has virtual shadow maps (mrdoob/three.js#36080) merged into it, which `page/scene.html` gives to the sun:

```sh
git fetch origin pull/36080/head:pr-36080
git worktree add --detach ~/Coding/.worktrees/radiance-explainer-builds/cascades bhouston/split-radiance-cascades-voxel-clipmap
git -C ~/Coding/.worktrees/radiance-explainer-builds/cascades merge pr-36080

node tools/build.js --draft --script short     # <output root>/out/short-draft.mp4
node tools/build.js --script short             # <output root>/out/short-final.mp4
node tools/preview.js short-3 --script short
```

## References

- Sannikov, [Radiance Cascades: A Novel Approach to Calculating Global Illumination](https://github.com/Raikiri/RadianceCascadesPaper), 2023
- Osborne and Sannikov, [Radiance Cascades: A Novel High-Resolution Formal Solution for Multidimensional Non-LTE Radiative Transfer](https://arxiv.org/abs/2408.14425), 2024 (the bilinear fix)
- Freeman, Sannikov and Margel, [Holographic Radiance Cascades for 2D Global Illumination](https://arxiv.org/abs/2505.02041), 2025
- Freeman, Sannikov and Pitt-Francis, [Split Radiance Cascades: Real-Time Global Illumination via Sparse Radiance Probes](https://arxiv.org/abs/2607.20384), 2026
- McGhee, [Radiance Sweeping: An interactive explainer](https://jason.today/radiance-sweeping-explainer)
- abyssmadeuspart, [3D radiance sweeping](https://fragcoord.xyz/s/3nehib5a)
- Chai, Lee and Patankar, [Ray effect and false scattering in the discrete ordinates method](https://research.uaeu.ac.ae/en/publications/ray-effect-and-false-scattering-in-the-discrete-ordinates-method/), 1993
