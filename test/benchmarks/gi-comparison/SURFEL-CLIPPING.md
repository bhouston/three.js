# Surfel bright-sample clipping

Disabling the clamp restored missing light in Window Light and increased leakage across the Thin Divider. These scenes favor different settings. Keep the default clamp while evaluating a visibility-aware strategy.

## Method

Chrome on Apple M3 hardware WebGPU. Each run starts with a fresh surfel cache and holds the camera still. The quality captures use 160 × 90 pixels and 1,024 warm-up frames. The reference is an independent, 512-spp, eight-bounce diffuse CPU trace of the same box geometry and lights. Window Light uses the same fixture definition as the example's glTF and the reference evaluates the spot cone, falloff and triangle-equivalent box visibility. Its first surface connection to the spotlight is omitted, since the comparison scores indirect light. A separate upward-spotlight fixture with a white ceiling and a black floor matched a radial quadrature calculation of the floor center within 0.1% at 1,048,576 spp.

The images and errors are in linear diffuse irradiance divided by π, before primary-surface albedo. Interior nMAE is the sum of absolute RGB error divided by the sum of reference RGB. The score excludes directly visible emitters and geometry boundaries. Stationary change is the mean absolute difference between consecutive RGB frames divided by the mean RGB of both frames, over 60 adjacent pairs after the capture. This measures frame variation and includes any drift left at that point.

## Static scenes

| Scene and setting | Interior nMAE | Mean / reference | Relative frame change |
| --- | ---: | ---: | ---: |
| Window Light, clamp on | 13.63% | 92.06% | 0.092% |
| Window Light, clamp off | **12.60%** | 99.86% | 0.094% |
| Thin Divider, clamp on | **24.69%** | 97.30% | 0.101% |
| Thin Divider, clamp off | 25.85% | 102.86% | 0.121% |

For Window Light, floor error improved from 12.47% to 11.19%, and left-wall error improved from 14.97% to 13.07%. The aggregate improvement is smaller than the change in mean energy because part of the remaining error is spatial. Relative frame change increased by 0.002 percentage points. A separate 2,048-spp reference confirmed the result on the same GPU captures. The 512-spp and 2,048-spp references agreed on mean interior irradiance to 0.002%, and using the higher-sample target gave **9.76%** error with clipping and **7.42%** without clipping.

For Thin Divider, the scored shadowed floor has a zero reference. Its mean grew from **0.002273 to 0.003030** in linear irradiance/π, a **33.3%** increase in leakage. The lit-floor error was similar at 20.70% with clipping and 20.54% without it. Clipping suppresses some leaked light and the cache still needs a better visibility estimate at the divider.

## Emitter move

After warm-up in Emissive Room, the right emitter translates three units along +Z. The surfel trace refits the BVH and retires surfels near the old and new bounds. The moving object is held at its new position for the captures. Motion recovery bypasses clipping for 24 frames in both variants, so early differences can come from the caches built before the move.

| Interior nMAE | Before move | Frame 1 | Frame 4 | Frame 16 | Frame 60 | Frame 120 | Frame 300 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Clamp on | 15.50% | 26.39% | 24.89% | 19.18% | 15.78% | 14.21% | 14.51% |
| Clamp off | 11.33% | 23.88% | 22.63% | 17.20% | 14.44% | 12.66% | 11.63% |

With clipping off, the error stayed lower both before and after the move. Relative frame change over the 60 pairs after frame 300 went from 0.122% to 0.112%. This measures recovery from a single transform step. Rapid motion and scene types with rare spikes need their own run.

![Window Light, Thin Divider, and the moved emitter compared at the same exposure](results/surfel-clipping.webp)

The Window Light image uses the 2,048-spp reference. The movement images show frame 300 after the step.

## Throughput

Window Light beauty at 1280 × 720, with vsync and frame-rate limits disabled. Each configuration warmed up for four seconds and ran two successive five-second windows. Frame counts include the full renderer and surfel workload and wait for submitted GPU work to finish. Each row uses a fresh page.

| Setting | First window | Second window |
| --- | ---: | ---: |
| Clamp on | 632 frames in 5.015 s, 126.0 fps | 684 frames in 5.009 s, 136.5 fps |
| Clamp off | 516 frames in 5.022 s, 102.7 fps | 636 frames in 5.006 s, 127.0 fps |

These windows varied within each setting. Repeat in alternating order before attributing a throughput difference to the clamp.

## Reproduce

```sh
export PUPPETEER_EXECUTABLE_PATH="/path/to/Chrome"

for scene in window divider; do
  node test/benchmarks/gi-comparison.js --stage=quality \
    --cases=surfels,surfels-no-clamp --frames=1024 --samples=512 --stability-frames=60 \
    --width=160 --height=90 --room="test/benchmarks/gi-comparison/${scene}.json" \
    --output="/tmp/three-gi-surfels-clip/${scene}"
done

node test/benchmarks/gi-comparison.js --stage=recovery --scenarios=move \
  --cases=surfels,surfels-no-clamp --frames=1024 --samples=512 --stability-frames=60 \
  --width=160 --height=90 --output=/tmp/three-gi-surfels-clip/move

node test/benchmarks/gi-comparison.js --stage=timing --scene=window \
  --cases=surfels,surfels-no-clamp --width=1280 --height=720 \
  --output=/tmp/three-gi-surfels-clip/timing
```

For the higher-sample Window Light check, use the same quality command with `--samples=2048`. The original captures can also be scored again using `scoreReference` in [fixture.js](fixture.js) and the new reference JSON.
