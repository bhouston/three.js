# Do the real-time GI methods approach the path-traced reference?

**Surfels and panels improve during warm-up and retain substantial error when the scene is held still. VXGI settles earlier, with a larger interior error.** The progressive path tracer continues to reduce its error as more paths are traced.

## What we measured

Chrome on Apple M3 hardware WebGPU, 160 × 90, fixed camera, two emissive boxes and an opaque divider. The real-time examples and `three-gpu-pathtracer` 0.0.30 render the same camera, geometry, and materials. We compare full RGB radiance before exposure and tone mapping. Interior pixels are separated from geometry boundaries, and directly visible emitters are excluded from both scores. The reported error is the sum of absolute channel differences divided by the sum of reference RGB. Surface labels come from the independent CPU diffuse benchmark.

The undenoised, 16-bounce path tracer is the reference. Its intermediate images differed from the 4,096-spp checkpoint by **24.0% at 16 spp, 12.8% at 64 spp, 6.4% at 256 spp, and 2.8% at 1,024 spp** on interiors. These are checkpoints from one accumulation, so the images share samples. A separate 4,096-spp render with a 32-bounce cap differed from the 16-bounce image by **0.006%** on interiors. Real-time counts below are rendered frames. Each method spends a different number of cache updates, rays, or cone traces per frame.

| Real-time configuration | 64 frames | 256 frames | 1,024 frames | 2,048 frames | Mean interior radiance at 2,048, % of reference |
| --- | ---: | ---: | ---: | ---: | ---: |
| Surfels | 27.1% | **16.7%** | 18.8% | **18.8%** | 81.5% |
| Surfels, more rays, smaller surfels, longer warm-up, cosine | 31.3% | **14.9%** | 18.0% | 19.5% | 80.7% |
| Panels | 31.4% | 29.6% | 25.0% | **23.0%** | 79.7% |
| Panels, 4× atlas update budget | 31.4% | 29.6% | 25.0% | 23.0% | 79.7% |
| VXGI | 43.2% | 44.8% | 44.8% | 44.8% | 126.1% |
| VXGI, directional, 96³ and eight cones | 39.5% | **36.1%** | 36.2% | 36.1% | 83.0% |

Increasing the panel atlas update cap from 32K to 128K left the result unchanged at the displayed precision. Across settings, errors at boundaries remained large. At 2,048 frames they ranged from 44.8% to 65.8%. These scores include differences in primary visibility and anti-aliasing, in addition to differences in indirect lighting. This fixture ranks static beauty error under emissive illumination. Light changes, camera reveals, richly textured scenes, and sustained throughput require their own tests.

![The four linear beauty renders displayed at a common exposure](results/beauty-comparison.webp)

## Isolating two sources of bias

| Same-scene setting change | Interior error at 256 frames | Interior error at 8,192 frames | Mean interior radiance at 8,192, % of reference |
| --- | ---: | ---: | ---: |
| Surfels, clipping enabled | 17.1% | 20.2% | 80.0% |
| Surfels, clipping disabled | **11.5%** | **15.0%** | 85.5% |
| Panels, 75% atlas sample sharing | 29.6% | 22.4% | 80.8% |
| Panels, no atlas sample sharing | **23.8%** | **20.4%** | 84.0% |

Clipping rare bright contributions and blending neighboring texels both darkened this room. Turning each off reduced error. Both variants still retained substantial error at 8,192 frames. The controls are in the examples and the existing defaults remain available for evaluating noise and motion response. The viewer also starts a new reference accumulation when the surfel demo's emissive box moves.

## What extra work can improve

| Technique | What accumulates now | What to change |
| --- | --- | --- |
| Surfels | Rays hit triangle geometry, then obtain indirect radiance from neighboring surfels. The estimator switches from a warm-up average to a responsive multi-scale mean. | Test an equal-ray-weighted FP32 estimate with stationary history and no clipping. Separately sweep surfel spacing and visibility. Use exact hit lighting and unbiased continuation on a subset of rays to measure the error introduced by cached bounce lookup. |
| Panels | Stochastic updates populate an atlas and a screen gather. The atlas borrows neighboring samples and stores a compressed directional representation. The screen gather has bounded history. | Separate the atlas-only result from the final gather. Test a stationary FP32 average, then vary chart resolution, directional representation and visibility independently. Retrace missing or unreliable cache lookups against triangles before increasing the atlas budget again. |
| VXGI | Continuous updates propagate and filter radiance on a finite voxel clipmap. The gather samples cones over its filtered opacity and radiance. | Sweep voxel size and directional storage before adjusting the blend rate. A ray-traced visibility or radiance fallback can repair thin-wall leaks. A fixed voxel size and cone footprint discard geometry and lighting detail that additional frames cannot recover. |
| Path tracing | Each pixel averages additional paths through the original geometry and BSDFs. | Use enough samples and bounces to stabilize the target. Importance sampling and path guiding can reduce the sample cost if their weights match the sampling distributions. |

More samples help estimate the transport each method actually evaluates. To make a hybrid approach the triangle path-traced result, let the cache guide path selection while retaining triangle visibility, correct sampling weights, and unbiased continuation. Another option is to use exact paths to estimate a correction to the cache. Merely mixing in a fixed percentage of exact paths retains a fixed share of the cache bias.

Start with surfels if static diffuse accuracy is the priority. Measure unclipped surfels on the narrow-window and thin-divider presets, including frame-to-frame noise and light changes. For panels, make the atlas-only and final-gather paths independently comparable to a single-bounce reference. That will show whether the remaining under-lighting comes from atlas transport or reconstruction. Run throughput comparisons after those checks.

## Production guidance

Epic uses its progressive Path Tracer for ground-truth comparison. Lumen exposes settings for surface-cache and screen-probe quality under a real-time frame budget. Frostbite's GIBS presentation describes explicit bias introduced to reduce intersection work. The original voxel cone tracing paper likewise compares its approximation against an offline renderer. The practical workflow is to hold the reference fixed, isolate errors with controlled fixtures, and choose the tradeoff for the frame budget. [Epic Path Tracer](https://dev.epicgames.com/documentation/en-us/unreal-engine/path-tracer-in-unreal-engine) · [Lumen Performance Guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-performance-guide-for-unreal-engine) · [Frostbite GIBS, SIGGRAPH 2024](https://advances.realtimerendering.com/s2024/content/EA-GIBS2/Apers_Advances-s2024_Shipping-Dynamic-GI.pdf) · [Crassin et al., voxel cone tracing](https://research.nvidia.com/sites/default/files/pubs/2011-09_Interactive-Indirect-Illumination/GIVoxels-pg2011-authors.pdf) · [Monte Carlo convergence, pbrt](https://pbr-book.org/4ed/Monte_Carlo_Integration/Monte_Carlo_Basics)

## Reproduce

The following overrides produce the tuned configurations in the table. The case names are runner aliases and the options in the file determine the actual configuration.

```json
{
  "surfels-no-visibility": { "rays": 131072, "surfelSize": 0.025, "averageFrames": 1024, "sampling": "Cosine" },
  "panels": { "probeRayBudget": 262144 },
  "panels-interleaved": { "probeRayBudget": 262144, "atlasUpdateBudget": 131072 },
  "vxgi-directional": { "directionalRadiance": true, "coneCount": 8, "resolution": 96 }
}
```

```sh
PUPPETEER_EXECUTABLE_PATH="/path/to/Chrome" node test/benchmarks/gi-comparison.js \
  --stage=convergence --width=160 --height=90 \
  --cases=surfels,surfels-no-visibility,panels,panels-interleaved,vxgi,vxgi-directional \
  --settings=/tmp/gi-settings.json --output=/tmp/three-gi-convergence
```

Rerun the long single-setting comparison using:

```sh
PUPPETEER_EXECUTABLE_PATH="/path/to/Chrome" node test/benchmarks/gi-comparison.js \
  --stage=convergence --width=160 --height=90 --gi-checkpoints=64,256,1024,2048,8192 \
  --cases=panels,panels-no-sharing,surfels,surfels-no-clamp --output=/tmp/three-gi-ablation
```
