# Panel GI quality and throughput

Run the benchmark from a Three.js checkout with the panel GI example and the usual development dependencies installed.

```sh
PUPPETEER_EXECUTABLE_PATH="/path/to/Chrome" node test/benchmarks/panel-gi.js
```

Run `--stage=reference` to compute the reference separately, `--stage=quality` to capture the room, or `--stage=timing` to measure Sponza. Use `--output=/path/to/results` to share the reference between stages. The runner saves linear RGB images and per-region errors for the room, along with timing data and screenshots for Sponza.

## Quality

The diffuse reference traces the same box geometry and material colors, with eight bounces and 256 samples per pixel. The room is lit by two emissive boxes. The metric is the sum of absolute linear RGB errors divided by the sum of reference RGB. Interior samples exclude pixels next to another box's silhouette or contact boundary. Edge samples are those neighboring another box. The study excludes the directly visible emitters and compares irradiance divided by π, before display tone mapping or primary-surface albedo.

| Room at 320 × 180 | Probe rays on the captured frame | Interior error | Edge error |
| --- | ---: | ---: | ---: |
| Atlas alone | 0 | 28.9% | 63.9% |
| Atlas alone, no neighbor sharing | 0 | 13.8% | 60.2% |
| Atlas alone, half texel size | 0 | 24.8% | 57.4% |
| Atlas alone, no screen history | 0 | 28.4% | 63.6% |
| Uniform, 16,384 cap | 15,360 | 24.1% | 48.5% |
| Adaptive, 16,384 cap | 15,616 | 25.5% | 48.7% |
| Adaptive and screen-first, 16,384 cap | 15,616 | 25.5% | 48.7% |
| Uniform, denser grid and 65,536 cap | 58,880 | 23.8% | 45.3% |
| Uniform, native-resolution gather | 15,360 | 25.1% | 45.2% |
| Uniform, no screen history | 15,360 | 29.2% | 54.3% |

Uniform probes gave the largest improvement at edges among the changes compared against the default atlas, with a smaller improvement from using a denser grid. Adaptive placement reduced thin-divider interior error from 44.3% to 26.5% while floor error rose from 25.7% to 28.9%. The modes used nearly the same number of rays and gave similar aggregate edge errors. The screen-first variant changed the average RGB channel by 0.00002 in absolute linear units. The native-resolution case changes both the gather and reconstruction. It gives the combined effect of removing downsampling and its upsampling step. Removing neighbor sharing is promising for steady interior accuracy. The original measurements use a single settled frame.

Use `--stage=quality --stability-frames=24` to measure rolling noise after warm-up. The metric divides the absolute RGB change between consecutive frames by their mean irradiance, using only non-emissive receiver pixels.

The comparison uses one static room, a finite-sample path reference, and one captured frame after 850 updates. Per-frame probe counts vary with jitter and scene coverage. The ray counts in the table cover the final gather only. Atlas lighting work is independent of this budget.

## Sponza throughput

Apple M3, 1280 × 720. Each mode warms up and then runs two five-second windows of completed GPU batches. The frame time is the median of wall time divided by completed frames. Probe readback runs after timing.

| Mode | Configured probe ray cap | Final-frame probe rays | ms per completed frame |
| --- | ---: | ---: | ---: |
| Atlas alone | 0 | 0 | 20.54 |
| Uniform | 65,536 | 58,560 | 36.95 |
| Adaptive | 65,536 | 65,152 | 37.06 |
| Adaptive and screen-first | 65,536 | 65,152 | 37.73 |
| Uniform | 262,144 | 228,736 | 40.35 |
| Adaptive | 262,144 | 261,376 | 40.81 |
| Adaptive and screen-first | 262,144 | 261,376 | 41.18 |

The screen-first variant adds about 0.37–0.67 ms per completed frame at the tested caps. The two placement modes trace different numbers of rays at the same cap, so the timing includes both placement overhead and its effect on workload.

## Single-bounce isolation

Use `--stage=single-bounce --frames=2048 --stability-frames=24` to compare the atlas-only and final-gather outputs against the same emission-only CPU reference. The runner preserves the box geometry and emitter radiance and sets the diffuse albedo to black to cut indirect feedback. Both outputs show incoming irradiance divided by π before applying the receiver albedo.

This stage also measures probe-only diagnostics with the atlas fallback disabled. The linear probe captures include the filtered probe blend factor in their alpha channel. The summary includes scores over all receivers and over a common mask of pixels where that factor is at least 0.99. See the [single-bounce report](../gi-comparison/PANEL-SINGLE-BOUNCE.md) for commands and results.
