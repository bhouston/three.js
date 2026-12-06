# Diffuse GI comparison

The benchmark runs surfels, panels, and both VXGI radiance modes with matching geometry, camera, lighting, output resolution, and linear diffuse irradiance output. It runs against the source modules and saves results outside the checkout.

```sh
PUPPETEER_EXECUTABLE_PATH="/path/to/Chrome" node test/benchmarks/gi-comparison.js \
  --output=/tmp/three-gi-comparison --samples=256 --max-ms=5
```

Run on an idle hardware WebGPU adapter. The runner disables vsync, the frame-rate limit and software rasterizers. Each timing case warms up for at least four seconds after compilation, then runs two five-second windows by default. Frames are counted after all command buffers in their batch complete. Reported times include cache updates, the screen gather, its reconstruction and output to an offscreen render target. They exclude screenshot capture and readback.

The default 320 × 180 box room has two emissive boxes and a thin divider. Each mode renders 850 frames before the static capture. The CPU tracer evaluates the same room with eight diffuse bounces, using 64 samples per pixel by default. PNG captures share the same exposure. JSON includes linear pixel values and per-region error before exposure, primary-surface albedo, and display conversion. Regions exclude directly visible emitters. A zero-reference region retains mean irradiance and absolute error in linear units. Use `--stage=reference` to build the cached references separately.

The recovery stage gives each case a fresh page and warm cache before each change. It captures at 1, 4, 16, 60, 120, and 300 frames after the change and records cumulative elapsed milliseconds excluding readback. Set `--scenarios` to select a subset.

- `reveal` rotates the camera about its original eye. The report also scores pixels that lay outside the initial view.
- `light` switches on a warm point light with geometry held fixed. The CPU reference includes the light's contribution after the first surface bounce, matching the benchmark's indirect-only output for punctual lights.
- `move` translates the right emissive box and compares against the new geometry. VXGI marks this object dynamic. Panels use their standard geometry invalidation. The surfel demo's BVH stays at its original geometry, so this measures the limitation of that path.

The `--stage=quality`, `--stage=timing`, and `--stage=recovery` options run those stages independently. `--width`, `--height`, `--frames`, `--rounds` and `--seconds` set the workload. The minimum timing window is five seconds. With `--max-ms`, the report marks configurations meeting that median whole-frame budget.

The `--cases` option selects a comma-separated list from `surfels`, `surfels-no-visibility`, `surfels-visibility`, `panels`, `panels-interleaved`, `panels-atlas`, `vxgi`, and `vxgi-directional`. Use `--settings=/path/to/settings.json` to override the named cases' parameters. For example, this file compares lower-cost presets with `--cases=surfels,panels,vxgi`.

```json
{
  "surfels": { "rays": 16384 },
  "panels": { "atlasUpdateBudget": 8192, "probeRayBudget": 16384 },
  "vxgi": { "coneCount": 2, "coneAngle": 45, "directionalRadiance": true }
}
```

The `--room` option takes a JSON file using the [default room format](../panel-gi/room.json). Run custom rooms with `--stage=quality` or `--stage=timing` to vary the geometry independently of the default recovery script.

## Thin divider

The [divider fixture](divider.json) places an emissive box on one side of a 3 cm opaque divider. The path-traced reference is black on the shadowed floor. Use that region's mean irradiance to quantify spill.

```sh
PUPPETEER_EXECUTABLE_PATH="/path/to/Chrome" node test/benchmarks/gi-comparison.js \
  --stage=quality --room=test/benchmarks/gi-comparison/divider.json \
  --cases=surfels-no-visibility,surfels-visibility --width=192 --height=108 \
  --samples=128 --output=/tmp/three-gi-divider
```
