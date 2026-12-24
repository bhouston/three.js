# Diffuse GI comparison

The benchmark runs surfels, cards, and both VXGI radiance modes with matching geometry, camera, lighting, output resolution, and linear diffuse irradiance output. It runs against the source modules and saves results outside the checkout.

```sh
PUPPETEER_EXECUTABLE_PATH="/path/to/Chrome" node test/benchmarks/gi-comparison.js \
  --output=/tmp/three-gi-comparison --samples=256 --max-ms=5
```

Run on an idle hardware WebGPU adapter. The runner disables vsync, the frame-rate limit and software rasterizers. Each timing case warms up for at least four seconds after compilation, then runs two five-second windows by default. Frames are counted after all command buffers in their batch complete. Reported times include cache updates, the screen gather, its reconstruction and output to an offscreen render target. They exclude screenshot capture and readback.

The default 320 × 180 box room has two emissive boxes and a thin divider. Each mode renders 850 frames before the static capture. The CPU tracer evaluates the same room with eight diffuse bounces, using 64 samples per pixel by default. PNG captures share the same exposure. JSON includes linear pixel values and per-region error before exposure, primary-surface albedo, and display conversion. Regions exclude directly visible emitters. A zero-reference region retains mean irradiance and absolute error in linear units. Use `--stage=reference` to build the cached references separately.

The recovery stage gives each case a fresh page and warm cache before each change. It captures at 1, 4, 16, 60, 120, and 300 frames after the change and records cumulative elapsed milliseconds excluding readback. Set `--scenarios` to select a subset.

- `reveal` rotates the camera about its original eye. The report also scores pixels that lay outside the initial view.
- `light` switches on a warm point light with geometry held fixed. The CPU reference includes the light's contribution after the first surface bounce, matching the benchmark's indirect-only output for punctual lights.
- `move` translates the right emissive box and compares against the new geometry. VXGI marks this object dynamic. Cards use their standard geometry invalidation. Surfels refit the scene BVH for rigid transforms and recycle surfels near the old and new bounds.

The `--stage=quality`, `--stage=timing`, and `--stage=recovery` options run those stages independently. `--width`, `--height`, `--frames`, `--rounds` and `--seconds` set the workload. The minimum timing window is five seconds. With `--max-ms`, the report marks configurations meeting that median whole-frame budget.

The `--cases` option selects a comma-separated list from `surfels`, `surfels-no-visibility`, `surfels-visibility`, `cards`, `cards-interleaved`, `cards-atlas`, `vxgi`, and `vxgi-directional`. Use `--settings=/path/to/settings.json` to override the named cases' parameters. For example, this file compares lower-cost presets with `--cases=surfels,cards,vxgi`.

```json
{
  "surfels": { "rays": 16384 },
  "cards": { "atlasUpdateBudget": 8192, "probeRayBudget": 16384 },
  "vxgi": { "coneCount": 2, "coneAngle": 45, "directionalRadiance": true }
}
```

The `--room` option takes a JSON file using the [default room format](../card-gi/room.json). Run custom rooms with `--stage=quality` or `--stage=timing` to vary the geometry independently of the default recovery script.

## Thin divider

The [divider fixture](divider.json) places an emissive box on one side of a 3 cm opaque divider. The path-traced reference is black on the shadowed floor. Use that region's mean irradiance to quantify spill.

```sh
PUPPETEER_EXECUTABLE_PATH="/path/to/Chrome" node test/benchmarks/gi-comparison.js \
  --stage=quality --room=test/benchmarks/gi-comparison/divider.json \
  --cases=surfels-no-visibility,surfels-visibility --width=192 --height=108 \
  --samples=128 --output=/tmp/three-gi-divider
```

For visibility ablations, compare `surfels-visibility` with these cases at the same ray target:

- `surfels-visibility-no-probes` learns depth only from irradiance rays.
- `surfels-visibility-full-res` gathers at full resolution.
- `surfels-visibility-point` reads one direction bin per query.
- `surfels-visibility-four-moments` estimates occlusion from four moments using the same probe schedule.

The individual grid and sampling cases are `surfels-uniform-grid`, `surfels-box-overlap`, `surfels-fixed-dispatch`, `surfels-vertex-textures`, `surfels-coarse-guide` and `surfels-frame-history`. The last case uses one weight per frame in the warm-up estimate and the original fixed short-term blend. See [Webgiya](https://juretriglav.si/surfel-based-global-illumination-on-the-web/) for the cascaded-grid, visibility and material-sampling techniques.

## Example scene presets

The surfel, card and Sponza VXGI examples share the same scene menu. Sponza stays the default, and the local presets are also available at `?scene=room`, `?scene=cornell`, `?scene=emissive`, `?scene=divider`, `?scene=window`, `?scene=reveal` and `?scene=warehouse`. The last two have a **Reveal view** button that moves the camera without clearing the GI cache.

The [glTF fixtures](../../../examples/models/gltf/GI/) include their own geometry, materials, lights and named cameras. They can be loaded in other viewers. Run `node utils/generateGIScenes.js` from the repository root to regenerate them. The emissive room and thin divider use the same geometry and materials as their CPU references.

Use `--stage=timing --scene=<id>` to benchmark the example's beauty view with its regular glTF loading path and initial camera pose. This mode records throughput, draw calls and rendered triangles, and skips the CPU reference. Warehouse uses spatial batches of GPU instances for its crates, shelves and rack posts so the renderer can cull sections independently. For example:

```sh
PUPPETEER_EXECUTABLE_PATH="/path/to/Chrome" node test/benchmarks/gi-comparison.js \
  --stage=timing --scene=warehouse --width=1280 --height=720 \
  --cases=surfels,cards,vxgi --output=/tmp/three-gi-warehouse
```

## Path-traced convergence

The three examples' **Compare** menu offers a split view and a full path-traced view. Use the sample menu to choose a stopping point. The tracer starts a fresh accumulation after camera, resolution, or supported lighting and geometry changes. On Sponza the comparison uses the captured sky cube for the environment and VXGI holds its sun position while the comparison is active.

Run the linear beauty comparison with a fixed camera and the emissive box room. The real-time checkpoints count rendered frames. The path-traced checkpoints count samples per pixel and complete when the least-sampled pixel reaches the target.

```sh
PUPPETEER_EXECUTABLE_PATH="/path/to/Chrome" node test/benchmarks/gi-comparison.js \
  --stage=convergence --width=160 --height=90 --output=/tmp/three-gi-convergence
```

Use `--gi-checkpoints=64,256,1024,2048` and `--pt-checkpoints=16,64,256,1024,4096` to change the sample schedule. The largest path-traced checkpoint is the comparison target. Use `--pt-bounces=32` to vary path depth. This mode saves the raw linear images and a JSON report with normalized absolute RGB error and mean radiance for each region. The reference uses the branch version of Three.js and `three-gpu-pathtracer` 0.0.30.

**Clamp Bright Samples** and **Atlas Sample Sharing** expose two variance and bias tradeoffs in the surfel and card demos. The runner's `surfels-no-clamp` and `cards-no-sharing` cases isolate those controls in fresh caches. Use the sample schedules and settings in the [measured convergence report](CONVERGENCE.md) to reproduce the results.

## Follow-up tests

- [Surfel clipping across three scenes](SURFEL-CLIPPING.md) compares settled accuracy, leakage, frame-to-frame variation and emitter-movement recovery. Use `--stability-frames=60` with `--stage=quality` or `--stage=recovery` to record frame deltas after the last capture.
- [Card atlas and final gather against single-bounce truth](CARD-SINGLE-BOUNCE.md) isolates emitter-to-receiver transport and evaluates the atlas and probe estimator separately.

## Surface cache convergence

Add `--cases=surface` to the convergence command to compare the surface-cache Cornell example with the same box-room fixture. The runner replaces its scene and camera with the fixture, removes the sun and sky, and supplies black miss radiance. A zero-intensity ambient light enables the material lighting context without contributing energy. The surface cache and tracer see the same emissive geometry and fixed camera; the final linear beauty readbacks include primary-surface albedo and emission. The surface case currently supports only `--stage=convergence`.

```sh
PUPPETEER_EXECUTABLE_PATH="/path/to/Chrome" node test/benchmarks/gi-comparison.js \
  --stage=convergence --cases=surface --width=160 --height=90 \
  --gi-checkpoints=64,256,1024,2048 --pt-checkpoints=64,256,1024,4096 \
  --output=/tmp/three-surface-convergence
```

The last path-traced checkpoint is the target, not an exact ground truth. Check earlier path-traced checkpoints against it in `results.json` to judge sampling noise before interpreting cache error. Scores exclude directly visible emitters and separate edges from interiors. The runner rejects an entirely black surface interior when the reference is lit, since a missing lighting context can otherwise masquerade as poor convergence. Use a static scene and avoid comparing these quality captures as frame-time measurements.
