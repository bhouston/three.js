# Baked Houston Stratified Noise: research notes

**Status: exploratory, Phase 1 not passed.** This is a research draft, not a claim of FAST parity or a finished implementation. The initial goal is a zero-download, spatially baked HSN sampler with analytic integer playback, evaluated against FAST under matched filters and budgets. The research plan and targets are hypotheses until reproduced with the same harness.

**GPU verification audit:** earlier SSR and 4K throughput pages reported an adapter obtained separately from the renderer's device. Those captures and throughput results cannot establish their rendering hardware, even where earlier notes call the reported adapter verified. New SSR candidate captures use a renderer-device binding check and passed on an NVIDIA Pascal adapter; the earlier reference remains device-unverified. Direct WebGPU optimizer and timer paths request their device from the checked adapter. Other GPU experiments must be assessed against their own adapter/device checks.

## Experiment 001: assumptions about playback and texture substitution

Reproduce with `node research/baked-hsn/check-assumptions.mjs`. The reference files `hsn.js` and `steps.js` are copied from [houston-stratified-noise](https://github.com/bhouston/houston-stratified-noise) at commit `2eaaf62332f1f8c8abe7c9c39ca74f821dfeaa45`, under the adjacent MIT license. This experiment uses development seeds 1–4, a 128 × 128 domain, the scalar golden step, and compares 32-bit values before conversion. It is a deterministic CPU arithmetic check, not a rendering or performance measurement.

| Seed | Equal at x and x + 128 | Threshold classifications changed at frame 1 | Equal at frame 4,000,000,000 |
| --- | ---: | ---: | ---: |
| 1 | 0 / 16,384 | 12,512 / 16,384 | 0 / 16,384 |
| 2 | 0 / 16,384 | 12,504 / 16,384 | 0 / 16,384 |
| 3 | 0 / 16,384 | 12,526 / 16,384 | 0 / 16,384 |
| 4 | 0 / 16,384 | 12,502 / 16,384 | 0 / 16,384 |

All tested values matched at frame 2³², as expected from u32 wrap. An odd 32-bit step has state period 2³²; frame 4 billion is a large-index correctness check, not the period. A repeated 128² texture differs from procedural HSN beyond its first tile even without optimization, so a mid-session substitution can change samples and introduce temporal artifacts. Refinement can also change values inside the tile. This experiment measures equality, not visible transition severity.

A common value rotation preserves circular spacings, but threshold membership changes as values wrap. It does not guarantee preservation of a thresholded spatial power spectrum. The changed classifications above illustrate the issue; they do not measure spectral change. Measure each playback rotation and arbitrary reset window explicitly.

## Phase 1 decision: gate open

The existing HSN repository provides bit-exact CPU references, spatial and temporal analysis, FAST assets, and an in-engine SSR/VXGI harness. Its GPU harness documentation records a corrected frame-clock bug: the historical captures predate the correction and must be rerun before describing them as consecutive noise-index measurements. The headline VXGI HSN result uses R4 steps (9.99 × 10⁻³); 9.26 is the separate R2 variant. These historical numbers are context, not reproduced results here. The temporal analysis alone is documented at approximately six minutes, so the complete under-five-minute gate has not been demonstrated.

The initial gate assessment preceded experiments 003–005 below. Only one spatial baseline metric has since been reproduced; GPU bake timing, FLIP evaluation, and the complete baseline suite remain open. Preserve seeds 5–8, VXGI, GGX and motion scenes for the frozen evaluation. Development work uses seeds 1–4 and the SSR scene.

Next: integrate the existing harness at pinned revisions; fix and verify capture clocks; reproduce baseline tables, including sample and texture quantization; add reset-history and low-frequency spectrum metrics; establish hardware-backed GPU timing and same-budget FAST/GSA controls. Do not enter the optimization phases until the Phase 1 and Phase 2 decisions are documented. The reported near-redundancy of tile phases in the HSN ablation makes the proposed phase-only explanation of the spectral floor a hypothesis requiring a direct test.

## Evaluation protocol

Report the independent seed as the quality experimental unit; repeated deterministic runs measure timing or execution variability, not independent quality samples. Preregister per-metric equivalence margins and paired analysis before examining held-out results. A confidence interval containing zero is inconclusive, not proof of parity: require a paired interval entirely within the equivalence margin, or report the gap or inconclusive outcome. Three repeats of two seeds may be too imprecise to establish equivalence.

Measure GPU execution with timestamp queries where available and report cold end-to-end wall time separately, including initialization, compilation, allocation, submission and queue completion. Report GPU identity and reject software adapters. Runtime throughput comparisons must warm up, run sequentially for several seconds without vsync or a frame cap, count completed work, and drain the queue between implementations.

The proposed loss and parallel move schedule remain unimplemented. For a spatial convolution of radius r, overlapping output footprints create interactions up to 2r in input space; a swap modifies two sites. A schedule must account for both sites and periodic boundaries before concurrent deltas can be assumed independent. Evaluate optimized masks after all temporal rotations and transformed integrands, and distinguish circularly spaced tile values from uniformity over all possible 24-bit output values.

## Sources

- [HSN reference and analysis](https://github.com/bhouston/houston-stratified-noise)
- [HSN article](https://ben3d.ca/blog/houston-stratified-noise)
- [FAST paper](https://arxiv.org/abs/2310.15364)
- [GPU Stratified Annealing](https://github.com/bhouston/three-gsa)

## Experiment 002: threshold spectrum over playback

Run `node research/baked-hsn/playback-spectrum.mjs`. For each development seed 1–4 and frame 0–7, threshold the 128² HSN field at 0.5, compute its unwindowed discrete Fourier transform at the 128 nonzero integer frequency bins inside 0.1 × Nyquist, average their powers, and normalize against the expected power of independent Bernoulli(0.5) white noise, N² × 0.25. The crop is treated as periodic. This intentionally probes one threshold and one step, not the full Tier A metric or FAST parity. Conjugate bins are both included; they are not independent observations. No held-out seeds were used.

| Seed | Frame 0, dB | Frame 1, dB | Range over frames 0–7, dB |
| --- | ---: | ---: | ---: |
| 1 | −19.40 | −19.36 | −19.88 to −18.92 |
| 2 | −18.17 | −17.95 | −20.54 to −17.44 |
| 3 | −18.67 | −18.55 | −20.39 to −17.91 |
| 4 | −18.23 | −18.79 | −19.25 to −17.90 |

Decision: the thresholded spectrum changes under playback; measuring frame 0 alone is insufficient. These deterministic exploratory values are not independent confidence intervals or a reproduction of the published spectrum, which may use different definitions. Extend the shared harness and compare identically quantized baselines before making quality claims.

## Experiment 003: development reset histories

Python 3.12 and the pinned dependencies in the HSN checkout's `analysis/requirements.txt` are required. At HSN commit `2eaaf62332f1f8c8abe7c9c39ca74f821dfeaa45`, run:

```text
python research/baked-hsn/reset_history.py PATH_TO_HSN_CHECKOUT > research/baked-hsn/reset-history.json
python research/baked-hsn/summarize_reset.py research/baked-hsn/reset-history.json
```

The script verifies hashes of the sampler and FAST atlas. On a 128² periodic field it evaluates four HSN development seeds paired with FAST windows beginning at frames 0, 8, 16 and 24. HSN's per-dimension seeds are `4*seed + dimension + 1`; HSN and FAST values are represented at 8-bit bin centers. The EMA starts with zero accumulated weight and is normalized over the available history (α = 0.1); error against the analytic integral is blurred with a periodic Gaussian σ = 1, radius 4. FAST's atlas is deterministic: the four windows use its first 32-slice cycle and are not independent FAST realizations; later cycles shift the tile, with playback repeating after 4,096 frames. The range is descriptive, not a confidence interval. This experiment has no optimized mask, no scene, and no held-out data. It does not reproduce the prior steady-state table.

| Integrand | Frames | HSN mean [range] | FAST mean [range] |
| --- | ---: | ---: | ---: |
| threshold_0.3 | 1 | 0.07780 [0.07645, 0.07952] | 0.05266 [0.05231, 0.05288] |
| threshold_0.3 | 2 | 0.04724 [0.04689, 0.04747] | 0.03418 [0.03382, 0.03449] |
| threshold_0.3 | 4 | 0.03065 [0.03024, 0.03085] | 0.02100 [0.02071, 0.02132] |
| threshold_0.3 | 8 | 0.01990 [0.01978, 0.02008] | 0.01314 [0.01306, 0.01333] |
| threshold_0.5 | 1 | 0.06685 [0.06592, 0.06789] | 0.05457 [0.05379, 0.05489] |
| threshold_0.5 | 2 | 0.03233 [0.03218, 0.03259] | 0.03463 [0.03419, 0.03498] |
| threshold_0.5 | 4 | 0.02281 [0.02253, 0.02324] | 0.02112 [0.02077, 0.02137] |
| threshold_0.5 | 8 | 0.00909 [0.00894, 0.00928] | 0.01318 [0.01296, 0.01340] |
| square | 1 | 0.05067 [0.05037, 0.05081] | 0.02705 [0.02689, 0.02721] |
| square | 2 | 0.02936 [0.02909, 0.02986] | 0.01621 [0.01616, 0.01638] |
| square | 4 | 0.01900 [0.01875, 0.01920] | 0.00873 [0.00866, 0.00881] |
| square | 8 | 0.01138 [0.01132, 0.01147] | 0.00477 [0.00474, 0.00480] |
| box_0.3_0.6 | 1 | 0.08639 [0.08543, 0.08751] | 0.05967 [0.05908, 0.06051] |
| box_0.3_0.6 | 2 | 0.06205 [0.06157, 0.06253] | 0.04113 [0.04078, 0.04140] |
| box_0.3_0.6 | 4 | 0.04074 [0.04045, 0.04135] | 0.02742 [0.02714, 0.02767] |
| box_0.3_0.6 | 8 | 0.03021 [0.03000, 0.03058] | 0.01853 [0.01841, 0.01866] |

Decision: the gap depends strongly on integrand and history length. FAST wins all sampled histories for `u²` and the two-value box; HSN wins at two and eight frames for the 0.5 threshold. Do not infer equivalence or generalize from these fixed windows. Next add independent masks/seeds and validated uncertainty, reproduce the original steady-state definitions without examining held-out seeds, and verify the corrected hardware capture.

## Experiment 004: scalar low-frequency power

Run `python research/baked-hsn/scalar_spectrum.py PATH_TO_HSN_CHECKOUT > research/baked-hsn/scalar-spectrum.json`. This evaluates the same four development seeds and FAST start frames as experiment 003, plus the next seven frames. Each 128² scalar field is quantized to 8-bit bin centers and treated as periodic. The metric averages DFT power over 128 non-DC bins within 0.1 Nyquist and divides by the exact expected per-bin white power for an independent 8-bit uniform field; the result is in dB. The script verifies Parseval's identity and hashes the sampler and texture. It measures scalar values, unlike experiment 002's binary threshold spectrum.

| Development seed / start frame | HSN mean dB [frame range] | FAST mean dB [frame range] |
| --- | ---: | ---: |
| 1 / 0 | −12.75 [−13.77, −11.80] | −25.59 [−26.67, −24.66] |
| 2 / 8 | −13.19 [−13.73, −12.40] | −25.68 [−26.68, −24.66] |
| 3 / 16 | −13.17 [−14.05, −12.07] | −25.63 [−25.98, −25.30] |
| 4 / 24 | −12.79 [−13.29, −12.37] | −25.65 [−26.47, −25.28] |

These are arithmetic means of frame dB values and descriptive frame ranges, not confidence intervals. FAST windows come from a single deterministic atlas; HSN seed and start frame both vary. The measured FAST depth is specific to this cutoff, scalar channel, finite texture, and white normalization, so it is not directly comparable to other published spectrum definitions. The Phase 1 gate remains open until the shared baseline and engine measurements are reproduced.

## Experiment 005: reproduce the published spatial threshold metric

Run `python research/baked-hsn/reproduce_spatial.py PATH_TO_HSN_CHECKOUT > research/baked-hsn/spatial-reproduction.json` with the pinned Python dependencies and HSN revision. The script reproduces the original σ = 1 filtered-threshold definition: 16 thresholds, 256² crop at (1024,1024), 32-pixel padding, four HSN/PCG seeds 1–4, and FAST spatial atlas slices 0, 4, 8 and 12. It compares the pooled RMSE to the three corresponding historical four-realization values. The source and texture are hash-checked. This is the original 24-bit procedural HSN versus 8-bit FAST protocol, not the matched-quantization protocol in experiments 003–004.

| Sampler | Reproduced RMSE | Published RMSE | Relative difference |
| --- | ---: | ---: | ---: |
| HSN | 0.0711489243 | 0.0711489243 | 0.000% |
| White PCG3D | 0.1151141047 | 0.1151141047 | 0.000% |
| FAST spatial | 0.0436232207 | 0.0436232207 | 0.000% |

The four-realization pooled threshold metric reproduces exactly on this machine; HSN/white is 0.618 and FAST/white is 0.379. The raw per-realization and per-threshold mean-square errors are committed for auditing. This is one Phase 1 metric, not the full table or a completed gate. The other historical spatial and temporal figures use different sample counts or scopes; do not run the original full suite as-is because it also consumes held-out seeds.

## Experiment 006: corrected-clock SSR development capture

On Windows 11, Chrome 159.0.8154.110, a verified non-fallback NVIDIA Pascal adapter (GTX 1050), capture the static SSR scene using the HSN GPU harness at HSN-research commit `2eaaf62332f1f8c8abe7c9c39ca74f821dfeaa45` and three.js head `34137c3756fa`. Apply its documented `analysis/gpu/patches/head.diff` and copy its harness files as described in `analysis/gpu/README.md`. On this Windows run, Chrome used hardware WebGPU and the flags `--enable-unsafe-webgpu --enable-gpu --ignore-gpu-blocklist --disable-frame-rate-limit --disable-gpu-vsync --disable-background-timer-throttling --disable-renderer-backgrounding`. The standard runner's macOS executable path and Metal flag were adapted for Windows. No throughput benchmark is claimed.

The reference is the average of four 1,024-frame white-noise captures (nominal seeds 1–4) on the head tree, each after 128 warmup frames. **Subsequent audit found that the seed only offsets the frame index by one, so these four references are heavily overlapping rather than independent.** Their average must not be treated as four independent estimates; the reference needs replacement. Three 256-frame HSN captures use warmups 128, 171 and 233. All seven captures report the corrected `manual-v1` frame clock, exact frame-index advance and no non-finite pixels; metadata is in `ssr-metadata/`. The white reference differs from the historical analysis, which mixed base and head captures. The three HSN runs are different history offsets of the same scene and seed, not independent scenes or seeds.

| Warmup | RMSE | Flicker RMS |
| ---: | ---: | ---: |
| 128 | 0.00304404 | 0.00247268 |
| 171 | 0.00305179 | 0.00247916 |
| 233 | 0.00304951 | 0.00248119 |

Mean RMSE is 0.00304845, with observed range [0.00304404, 0.00305179]. The 2.982 × 10⁻³ historical result used a different GPU, reference construction and a capture predating the frame-clock correction; this run cannot isolate those differences or establish reproduction within 2%. Matched FAST captures were subsequently added below. `python research/baked-hsn/analyze_ssr.py RAW_CAPTURE_DIRECTORY` regenerates the committed summary from the ten `*_mean.f32` files and JSON metadata; those large float files are retained in the task workspace, not committed, and their SHA-256 hashes are in `ssr-results.json`. This remains one static development scene with a noisy filtered white reference, not a 4,096-frame ground truth or a held-out evaluation.

### Matched FAST capture

Three additional captures use the documented FAST atlas (`noise=h`, 3,025,821 PNG bytes), the same scene, white reference and warmup/frame counts. The adapter, clock checks and non-finite checks also passed. The analysis script and `ssr-results.json` include all six runs.

| Warmup | HSN RMSE | FAST RMSE | HSN flicker RMS | FAST flicker RMS |
| ---: | ---: | ---: | ---: | ---: |
| 128 | 0.00304404 | 0.00304001 | 0.00247268 | 0.00246339 |
| 171 | 0.00305179 | 0.00303901 | 0.00247916 | 0.00246922 |
| 233 | 0.00304951 | 0.00304389 | 0.00248119 | 0.00246345 |

FAST mean RMSE is 0.00304097 [0.00303901, 0.00304389]; HSN mean is 0.00304845 [0.00304404, 0.00305179], 0.25% higher on this particular scene/reference. The bracketed intervals are observed ranges, not confidence intervals. Changing warmup does not create independent scene or seed samples; this result cannot establish equivalence and says nothing about disocclusion or motion. Preserve held-out VXGI and motion scenes for the frozen evaluation.

For a new run, install this checkout's Node dependencies, prepare the pinned head tree and HSN harness as described above, then run `node research/baked-hsn/run_ssr.mjs TREE OUTPUT CHROME_EXECUTABLE`. The runner uses the listed jobs and flags, verifies the hardware adapter and corrected clock, and closes its local server and browser. `--smoke` as a fourth argument executes only a two-frame plumbing check; it is not a quality measurement. The current run's float means and metadata are also supplied as the `ssr-captures.zip` swarm artifact for independent reanalysis.

### Exploratory LDR-FLIP on SSR snapshots

Install NVIDIA's BSD-licensed `flip-evaluator==1.7` in a separate environment; `flip -h` identifies version 1.7. Run `python research/baked-hsn/ssr_flip.py RAW_CAPTURE_DIRECTORY OUTPUT_DIRECTORY PATH_TO_FLIP_EXECUTABLE`. This uses the final captured frame of each run against the same four-white-mean reference. Every image is clamped to nonnegative linear light, Reinhard tone mapped, transformed to sRGB and rounded to 8-bit, then evaluated with LDR-FLIP's default viewing conditions (0.7 m from a 0.7 m-wide 4K display). Input metadata is checked for hardware and clock validity. The transforms, scores and PNG hashes are recorded in `ssr-flip.json`; the images and float inputs are supplied in the swarm artifacts `ssr-ldr/`, `ssr-captures.zip` and `ssr-last-frames.zip`.

| Sampler | Mean LDR-FLIP [range of three snapshots] |
| --- | ---: |
| HSN | 0.013661 [0.013456, 0.013992] |
| FAST | 0.014029 [0.013793, 0.014452] |

These are three temporally correlated snapshots from one static scene, compared to a filtered, noisy reference. They depend on the chosen tone mapper and viewing conditions, and do not establish perceptual parity or apply to motion, HDR-FLIP, other exposure settings or held-out scenes. FLIP reference: [NVIDIA FLIP](https://github.com/NVlabs/flip).

## Experiment 007: crossed development seeds and reset windows

Experiment 003 paired each seed with just one reset start, confounding those two factors. Repeat it with `python research/baked-hsn/reset_history.py PATH_TO_HSN_CHECKOUT --crossed > research/baked-hsn/reset-crossed.json`, then run `python research/baked-hsn/summarize_crossed.py research/baked-hsn/reset-crossed.json`. Each of the four HSN seeds is evaluated at each of the four starts; FAST's single deterministic atlas is evaluated once per start. The HSN range below is across the four seed means after averaging their four windows. The FAST range is across the four windows. Neither is a confidence interval, and the four FAST windows are not independent atlases.

| Integrand | Frames | HSN seed mean [seed range] | FAST window mean [window range] |
| --- | ---: | ---: | ---: |
| threshold_0.3 | 1 | 0.07745 [0.07696, 0.07820] | 0.05266 [0.05231, 0.05288] |
| threshold_0.3 | 2 | 0.04710 [0.04677, 0.04726] | 0.03418 [0.03382, 0.03449] |
| threshold_0.3 | 4 | 0.03074 [0.03050, 0.03094] | 0.02100 [0.02071, 0.02132] |
| threshold_0.3 | 8 | 0.01997 [0.01989, 0.02015] | 0.01314 [0.01306, 0.01333] |
| threshold_0.5 | 1 | 0.06660 [0.06563, 0.06822] | 0.05457 [0.05379, 0.05489] |
| threshold_0.5 | 2 | 0.03246 [0.03219, 0.03271] | 0.03463 [0.03419, 0.03498] |
| threshold_0.5 | 4 | 0.02310 [0.02247, 0.02358] | 0.02112 [0.02077, 0.02137] |
| threshold_0.5 | 8 | 0.00909 [0.00900, 0.00915] | 0.01318 [0.01296, 0.01340] |
| square | 1 | 0.05096 [0.05050, 0.05147] | 0.02705 [0.02689, 0.02721] |
| square | 2 | 0.02926 [0.02895, 0.02953] | 0.01621 [0.01616, 0.01638] |
| square | 4 | 0.01916 [0.01889, 0.01926] | 0.00873 [0.00866, 0.00881] |
| square | 8 | 0.01142 [0.01138, 0.01147] | 0.00477 [0.00474, 0.00480] |
| box_0.3_0.6 | 1 | 0.08666 [0.08606, 0.08693] | 0.05967 [0.05908, 0.06051] |
| box_0.3_0.6 | 2 | 0.06223 [0.06176, 0.06262] | 0.04113 [0.04078, 0.04140] |
| box_0.3_0.6 | 4 | 0.04097 [0.04066, 0.04129] | 0.02742 [0.02714, 0.02767] |
| box_0.3_0.6 | 8 | 0.03028 [0.03008, 0.03047] | 0.01853 [0.01841, 0.01866] |

Decision: the qualitative results of experiment 003 survive crossing the selected seeds and starts. The large `u²` gap remains a development observation requiring a broader, independent seed/atlas design before statistical claims. No held-out scene or seed was evaluated.

## Experiment 008: sustained 1080p SSR throughput

The corrected-clock hardware harness was run sequentially in the order HSN, FAST / FAST, HSN / HSN, FAST. Each implementation warmed for 60 frames, drained the queue, rendered offscreen without a frame cap or vsync for at least five seconds, waited for completed GPU work in batches of four frames, and drained again before switching. The full scene includes SSR, denoising and TRAA at 1920×1080; it is not a 4K isolated per-value noise benchmark. Hardware and browser are as in experiment 006. Reproduce the table with `python research/baked-hsn/summarize_throughput.py research/baked-hsn/ssr-metadata`; use the SSR runner with `--throughput` to collect a new run.

| Sampler | Round | Completed frames | Seconds | Frames/s |
| --- | ---: | ---: | ---: | ---: |
| HSN | 1 | 212 | 5.0212 | 42.221 |
| HSN | 2 | 212 | 5.0851 | 41.690 |
| HSN | 3 | 212 | 5.0799 | 41.733 |
| HSN | mean [range] | - | - | 41.882 [41.690, 42.221] |
| FAST | 1 | 216 | 5.0952 | 42.393 |
| FAST | 2 | 212 | 5.0062 | 42.347 |
| FAST | 3 | 212 | 5.0246 | 42.192 |
| FAST | mean [range] | - | - | 42.311 [42.192, 42.393] |

These three rounds measure the same scene on one GPU and their ranges are descriptive, not confidence intervals. The approximately 1% difference in mean whole-scene throughput may reflect other GPU load and is not evidence of sampler-cost parity. Isolated runtime cost, bake timing and other hardware remain unmeasured.

A second six-run set validated the reusable runner, with the same conditions and ordering. Its metadata is in `ssr-metadata/throughput-validation/`; use the same summary script on that directory. HSN averaged 41.971 fps [41.860, 42.046] and FAST 42.299 fps [42.069, 42.560]. This is a second measurement session, not six independent scenes.

## Experiment 009: two-value threshold grid after resets

Run `python research/baked-hsn/box_thresholds.py PATH_TO_HSN_CHECKOUT > research/baked-hsn/box-thresholds.json`, followed by `python research/baked-hsn/summarize_boxes.py research/baked-hsn/box-thresholds.json`. The flat-field integrands are the 16 boxes `u < a and v < b` for each `a,b` in {0.2, 0.4, 0.6, 0.8}, with analytic integral `a*b`. The script pools mean-square error over these 16 integrands before taking the square root for each run. It uses the crossed development seeds and starts, 8-bit bin-center quantization, normalized EMA α=0.1 and periodic σ=1 Gaussian of experiment 007. HSN ranges are over seed means; FAST ranges are over start windows of its one atlas. These are not confidence intervals.

| Frames | HSN seed mean [seed range] | FAST window mean [window range] |
| ---: | ---: | ---: |
| 1 | 0.08518 [0.08497, 0.08539] | 0.06186 [0.06168, 0.06207] |
| 2 | 0.05970 [0.05961, 0.05979] | 0.04255 [0.04236, 0.04269] |
| 4 | 0.03982 [0.03977, 0.03987] | 0.02880 [0.02877, 0.02883] |
| 8 | 0.02936 [0.02929, 0.02945] | 0.01938 [0.01930, 0.01945] |

Decision: in this grid FAST has lower pooled error at every tested history length. This is a new development metric, not a reproduction of the previously reported 2-value aggregate, which used a different integrand set. Individual threshold mean-square errors and all seed/window observations are recorded in the JSON; independent atlas and held-out evaluation are still required.

## Reproduce the recorded development data

With the pinned HSN checkout and its Python requirements installed, `python research/baked-hsn/regenerate.py PATH_TO_HSN_CHECKOUT` reruns and compares all committed CPU experiment JSON. Supply a second argument pointing to a directory containing the archived SSR mean floats and metadata to recompute the SSR metrics too. It checks hashes and compares numeric outputs with a tight floating-point tolerance. This command covers only the recorded development results; it does not rebuild unimplemented figures, rerun GPU capture or establish the Phase 1 gate. FLIP and throughput summaries have the separate commands documented above.

## Experiment 010: isolated 4K sampler passes

A 3840×2160 offscreen RGBA32Float target receives a fullscreen pass. The output-only pass writes a coordinate gradient; HSN scalar computes one independently seeded value with the first R4 step and replicates it in RGB; HSN four-value computes all four independently seeded R4 dimensions. FAST scalar uses the x component of the vec4 FAST atlas sampler and replicates it; FAST four-value writes all four components. All use the same target and draw path. This is the FAST **vector-atlas channel**, not a separate scalar-optimized texture implementation. Shaders, per-run metadata and the exact page are under `noise4k/` and `measure_noise_4k.html`.

Each variant warms up for 60 frames and then measures at least five seconds of GPU-completed frames, in batches of four with queue drains. Three orders are: baseline, HSN1, FAST1, HSN4, FAST4; the reverse; and baseline, FAST1, HSN1, FAST4, HSN4. Vsync and frame limits were disabled. The physical GPU, browser and clock are those in experiment 006. Generate the table with `python research/baked-hsn/summarize_noise4k.py research/baked-hsn/noise4k`.

| Pass | Mean fps [range] | Completed frames / seconds by round |
| --- | ---: | --- |
| Output only | 530.40 [525.90, 535.44] | 2680 / 5.0052, 2632 / 5.0048, 2652 / 5.0051 |
| HSN scalar | 511.89 [510.25, 513.85] | 2560 / 5.0041, 2572 / 5.0054, 2552 / 5.0015 |
| FAST scalar | 526.45 [523.58, 529.83] | 2652 / 5.0054, 2620 / 5.0040, 2632 / 5.0044 |
| HSN four values | 305.17 [304.07, 306.69] | 1536 / 5.0083, 1524 / 5.0009, 1524 / 5.0120 |
| FAST four values | 534.00 [523.71, 544.08] | 2724 / 5.0066, 2620 / 5.0028, 2672 / 5.0019 |

The 15 generated WGSL files confirm that the measured HSN four-value shader computes four values, and both FAST shaders contain two `textureLoad` expressions. The backend compiler may remove the unused second result in the scalar shader; these source expressions are not a machine-instruction count. The output-only baseline is near the scalar passes, so the scalar timing difference does not isolate sampler cost. Four-value HSN has lower throughput in this configuration, but frame throughput cannot be converted directly to per-query latency; target bandwidth, compiler and cache behavior, and shared GPU load are confounders. There is no baked-HSN pass yet and these ranges are not statistical confidence intervals.

To collect new measurements, prepare the pinned head and harness as in experiment 006, copy `research/baked-hsn/measure_noise_4k.html` to that tree's `examples/`, then run the SSR runner with `--noise4k`. The runner validation used only its output-only pass and completed 2,628 frames in 5.0041 s (525.17 fps); its metadata and shader are in `noise4k/runner-validation/`. This is a separate plumbing check, not another sampler comparison.

## Experiment 011: scalar threshold grid after resets

Run `python research/baked-hsn/scalar_thresholds.py PATH_TO_HSN_CHECKOUT > research/baked-hsn/scalar-thresholds.json`, then summarize with `python research/baked-hsn/summarize_boxes.py research/baked-hsn/scalar-thresholds.json`. This is the same crossed seed/start and filtering protocol as experiment 009, with 16 evenly spaced scalar threshold integrands `(i + 0.5)/16` and the FAST atlas's scalar channel. Error is pooled in mean-square space before the square root per run. The HSN range is across seed means; the FAST range is across start windows of a single atlas. They are descriptive ranges, not confidence intervals.

| Frames | HSN seed mean [seed range] | FAST window mean [window range] |
| ---: | ---: | ---: |
| 1 | 0.07139 [0.07115, 0.07176] | 0.05033 [0.05006, 0.05052] |
| 2 | 0.04232 [0.04212, 0.04250] | 0.03300 [0.03293, 0.03304] |
| 4 | 0.02838 [0.02813, 0.02849] | 0.02076 [0.02070, 0.02079] |
| 8 | 0.01631 [0.01623, 0.01638] | 0.01313 [0.01310, 0.01317] |

Decision: FAST has lower pooled error in all four sampled histories under this definition. Its frame-1 mean is 0.05033 and HSN's is 0.07139, a 41.8% gap; this differs from prior aggregate figures because of the selected windows, quantization and filter boundary protocol. Individual threshold errors and all seed/window observations are in the JSON; these do not establish a general parity claim.

## Experiment 012: synthetic GPU timer validation

This instrumentation probe is **not a bHSN bake**. Each run launches a fresh Chrome process and requests a fresh verified NVIDIA device with `timestamp-query`. It creates a compute pipeline, dispatches 65,536 simple u32 hash outputs, resolves two pass timestamps, copies all outputs and timestamps, and waits for the GPU queue. CPU validation checks every output against an independent integer reference. No rendering throughput or per-frame timing is inferred. Run `node research/baked-hsn/run_bake_timer_probe.mjs OUTPUT_DIRECTORY CHROME_EXECUTABLE`; summarize the recorded sessions with `python research/baked-hsn/summarize_bake_timer.py research/baked-hsn/bake-timer-probe`.

GPU time covers only the compute pass. Queue wall time starts just before adapter request and ends after queue completion; it includes adapter/device request, compilation, pipeline and buffer creation, dispatch, timestamp resolution and output copy, but excludes process launch and CPU mapping. The extended runs also record time through mapping (`mappedWallMs`) and through CPU validation (`validatedWallMs` in JSON). A new device does not guarantee an empty browser, OS or driver cache; these are fresh-process observations, not a guaranteed cache-cold distribution. Chrome version and adapter are recorded per run.

| Session | Run | Queue wall ms | Mapped wall ms | GPU pass ms |
| --- | ---: | ---: | ---: | ---: |
| initial | 1 | 406.40 | not recorded | 0.021344 |
| initial | 2 | 503.60 | not recorded | 0.018688 |
| initial | 3 | 458.70 | not recorded | 0.018624 |
| runner validation | 1 | 336.70 | not recorded | 0.019392 |
| runner validation | 2 | 272.50 | not recorded | 0.018336 |
| runner validation | 3 | 272.70 | not recorded | 0.019616 |
| extended | 1 | 272.40 | 272.70 | 0.019040 |
| extended | 2 | 224.10 | 224.50 | 0.019616 |
| extended | 3 | 234.10 | 234.50 | 0.017472 |

Decision: timestamps and queue completion are available and the synthetic outputs validate on this GPU; pass time and startup-inclusive wall time differ by orders of magnitude. The wall values must not be presented as bake times or generalized to other GPUs. The actual baker, timestamp boundaries, best-so-far output and budget overshoot remain to be implemented and measured.

## Experiment 013: additional reconstruction filters

The crossed development reset-history protocol has also been evaluated under σ=2 Gaussian and 3×3 binomial filtering. Definitions, reproducibility commands, full results and the decision are in [filter-histories-notes.md](filter-histories-notes.md) and its generated table. The tested two-value box favors FAST at all four history lengths under both filters; scalar results vary by threshold and age. Two independent filter tests pass. These results use one FAST atlas and do not establish statistical parity.

[The generated observation log](observation-log.md) indexes committed development measurements one metric row at a time, with same-condition deltas where supported. It does not treat repeated windows as independent experiments or assert parity.

## Experiment 014: sensitivity of spectral shape to averaging

`spectral_shape.py` computes individual 128² value-field periodograms for four development seed/start pairs and eight successive frames, then also measures their mean periodogram. Values use identical 8-bit bin centers and periodic boundaries. Anisotropy is the mean over rounded radial bins 4–64 of 10 log10 of the within-ring variance divided by squared mean power; peak is the largest bin's share of total power. For the mean of these 32 **correlated** fields, HSN gives −13.22 dB and 0.0178% and FAST gives −14.15 dB and 0.0149%, respectively. Individual-frame HSN anisotropy ranges from −0.40 to −0.04 dB; FAST ranges from −0.42 to +0.04 dB.

Decision: spectral averaging materially changes both statistics. These are descriptive development probes, not independent runs, not a test of the prescribed Tier B thresholds, and not reproduction of the historical eight-realization protocol. In particular, FAST is a single fixed atlas, and HSN seeds and starts are paired rather than crossed. Individual observations and exact definitions are recorded in [spectral-shape.json](spectral-shape.json); regenerate with `python research/baked-hsn/spectral_shape.py HSN_CHECKOUT`.

## Experiment 015: historical temporal-spectrum reproduction

The historical temporal-spectrum rows for HSN, PCG white and FAST reproduce all 18 archived metrics within 6.7×10⁻¹⁶ relative difference. The development-seed extension and the exact mapping of the historical HSN seed are documented in [temporal-spectrum-reproduction.md](temporal-spectrum-reproduction.md). This is one historical metric family, not a Phase 1 gate pass or a same-quantization comparison.

## Experiment 016: historical spatial quality over time

The historical HSN, PCG white and FAST spatial-over-time rows reproduce 54 archived values within 5.6×10⁻¹⁷ absolute difference. Definitions, development seed results and limitations are in [spatial-over-time-reproduction.md](spatial-over-time-reproduction.md). The historical samplers use different quantization and FAST is one fixed atlas; this does not establish parity.

## Experiment 017: historical two-value convergence

The historical two-value prefix convergence suite reproduces 228 archived values across HSN, PCG white and FAST within 5.0×10⁻¹⁶ relative difference. It includes 14 flat-field integrands and all 11 prefix lengths. At 256 frames the historical grouped HSN RMSE is 0.005179 versus 0.009963 for one fixed FAST atlas; the historical precision differs between samplers and no spatial reconstruction is applied. See [two-value-convergence-reproduction.md](two-value-convergence-reproduction.md) for the development seed pairs and full limitations. This does not establish short-history or scene parity.

## Experiment 018: disk-warped reset histories

A same-quantization development probe measures disk x, x² and a disk-cap indicator after 1, 2, 4 and 8 frames of normalized EMA and σ=1 filtering. Results vary with integrand and history length, with both HSN and FAST winning some cases. [The experiment notes](disk-warp-histories.md) give per-condition ranges, exact discrete integrals and limitations; these are correlated windows and a single FAST atlas, not evidence of parity.

## Experiment 019: 14 two-value integrands with matched quantization

The historical two-value integrands are also evaluated with both samplers at 8-bit bin centers. Pooled reset-history RMSE at 1, 2, 4 and 8 frames is 0.09491, 0.06409, 0.03808 and 0.02640 for HSN versus 0.06071, 0.04170, 0.02818 and 0.01899 for FAST. The 256-frame unfiltered prefix RMSE is 0.00524 versus 0.00996. [The experiment notes](two-value-quantized.md) specify aggregation, the continuous integral reference, all seed mappings and uncertainty limits. FAST is a single atlas and windows are correlated, so these development results do not establish parity.

## Experiment 020: two-value threshold grid across filters

The 16-box threshold grid now covers σ=1 and σ=2 Gaussians and a 3×3 binomial filter at each reset age. FAST's pooled mean error is lower at all tested ages under the two additional filters. The σ=1 values independently match all 1,280 corresponding existing per-threshold measurements. [The experiment notes](two-value-filter-grid.md) record exact definitions, ranges and the fixed-atlas limitation; the results do not establish parity.

## Experiment 021: ten one-value integrands with matched quantization

With both samplers at 8-bit bin centers, pooled reset RMSE over ten historical scalar integrands at 1, 2, 4 and 8 frames is 0.06365, 0.03676, 0.02292 and 0.01314 for HSN versus 0.04612, 0.03000, 0.01845 and 0.01146 for FAST. The unfiltered 256-frame prefix is 0.00276 versus 0.00567. [The notes](one-value-quantized.md) document the exact integrands, references, root seed mapping and correlated windows. This is a flat-field development comparison with one FAST atlas, not a parity claim.
## Experiment 022: historical D2 spectrum definitions on development inputs

`spectral_ensemble_dev.py` applies the historical spatial D2 formulas to HSN and PCG seeds 1–4 and FAST spatial atlas slices 0, 4, 8 and 12. Each value is calculated from the **mean of four periodograms**. HSN and PCG use 256² FFTs and 24-bit values; FAST uses 128² FFTs and 8-bit bin centers, as in the historical analysis. The 50% mask peak also uses a 128² crop and a separately windowed version. Mean value-field ring anisotropy is −6.116 dB HSN, −6.088 dB PCG and −6.335 dB FAST. The Hann-windowed 128² threshold peak fractions are 0.0477%, 0.0229% and 0.0342%, respectively. These are descriptive single ensembles, not independent replicated estimates or equal-precision comparisons; the FAST slices come from one fixed atlas.

The published HSN −9.1 dB used eight realizations, so this four-realization result cannot be used as a 2% reproduction or judged against the −9 dB target. Anisotropy depends strongly on averaging count; the 32 correlated frames in `spectral_shape.py` likewise do not create 32 independent realizations. `verify_spectral_ensemble_original.py HSN_CHECKOUT` reproduces all 21 D2 values against the pinned original `compute()` while replacing its field loader with a four-development-field loader, including its additional HSN probe; the original unmodified loader would read held-out seeds. Tests use synthetic Fourier fields; `regenerate.py` rebuilds the development numbers. No held-out inputs were evaluated.

For the same frame-0 HSN 256² crops, the 256-bin histogram has expected count 256 per bin but observed minimum–maximum counts of 240–271, 242–272, 235–272 and 223–282 for seeds 1–4, respectively. Thus none meets exact 8-bit global uniformity. In contrast, every aligned 8×8 tile in each crop has exactly one value in each of the 64 equal strata. This check concerns the unbaked procedural baseline at frame 0; it neither proves all-frame behavior nor determines whether a refined mask can achieve both properties.

## Experiment 023: void-and-cluster with Weyl playback

A 64² void-and-cluster mask with the reference Weyl playback is evaluated on the same scalar and two-value development flat-field suites. Its mean two-value pooled reset RMSE at 1, 2, 4 and 8 frames is 0.08230, 0.05680, 0.03444 and 0.02284. The mask is generated locally from the pinned MIT-licensed reference and has 12-bit ranks; output is quantized to 8-bit bin centers after float32 playback. [The notes](vc-weyl-baseline.md) give the full results and limitations. This is one mask and correlated windows, not a statistical parity claim or an 8-bit storage measurement.

A [baseline asset and playback audit](baseline-asset-audit.md) records the pinned hashes, channel mapping, sampler periods, cross-harness differences and provenance guard for future SSR captures.

## Experiment 024: STBN baseline

The pinned NVIDIA STBN research archive is evaluated with native 8-bit bin centers on the same development reset and prefix suites. All 24 historical per-integrand 256-frame values match the archived reference. [The notes](stbn-baseline.md) specify provenance, license, playback and full results. The restricted atlas is kept outside this repository; the comparison uses one fixed atlas and correlated windows and does not establish parity.

## Experiment 025: GSA scalar baseline

The pinned precomputed GSA scalar atlas is evaluated with the matched one-value development suite. Its mean pooled reset RMSE at 1, 2, 4 and 8 frames is 0.04257, 0.02776, 0.01745 and 0.01099. [The notes](gsa-baseline.md) document the external source, playback checks and limitations. This is one fixed scalar atlas; no two-value, bake-time or statistical parity claim is made.

## Experiment 026: matched-quantization white floor

PCG white samples with four salt seeds have been evaluated on the same one- and two-value development suites. [The notes](white-baseline.md) include the results, exact seed namespace and an analytical filter-variance sanity check. Repeated windows are correlated, and no statistical independence is assumed for the hash.

## Experiment 027: longer salted SSR reference

Four 4,096-frame static SSR white captures using distinct run salts are compared with the earlier, heavily overlapping 1,024-frame captures in [the reference audit](ssr-reference-4096.md). The old and new reference means differ by 0.000232706 RGB RMS. Against the longer reference the existing HSN and FAST capture means have RMSE 0.00304166 and 0.00303160, respectively. These are descriptive results on one filtered scene, not ground truth or a parity test. The four reference captures alone took 687 seconds on this GPU, exceeding the five-minute complete-suite gate; the full gate remains open.

## Experiment 028: matched scalar threshold spectra

The 50% scalar-threshold low-frequency spectrum is compared across the six development samplers at frames 0, 1, 7 and 100 with matched 8-bit output. HSN's mean is −19.54 dB and the FAST spatiotemporal atlas's is −15.56 dB under this finite-white normalization. [The notes](development-spectra.md) define the frequency band, log averaging, correlated windows and fixed-asset limitations. One threshold and four frames do not establish quality or parity, and the comparison is not the spatial-only FAST target.

## Experiment 029: historical FAST spatial spectrum

All eight fields of the historical FAST spatial D2 row reproduce from the pinned atlas and original slice selection. [The notes](fast-spatial-d2.md) give the definitions and tests. The eight slices share one atlas and are not independent realizations; this check does not evaluate held-out HSN or white seeds or establish the eight-seed HSN result.

## Experiment 030: animated IGN baseline

The pinned continuously animated IGN scalar baseline and its historical fixed-offset second component are evaluated with matched 8-bit output. All 24 historical unquantized 256-frame per-integrand values reproduce. [The notes](ign-baseline.md) document that the two components are correlated; the two-value measurements diagnose that specific construction rather than an independent two-dimensional IGN sampler.


### Development short-history figure

![Short-history error on development flat fields](figures/short-history-development.svg)

Regenerate the SVG and 200 dpi PNG with `python research/baked-hsn/plot_short_history.py`; the script consumes only the eight committed baseline JSON files. The bands show the range of four HSN root-seed means and four PCG salt-seed means, and four PCG-offset Weyl seed means, or the range of four correlated reset windows for each fixed FAST atlas, STBN atlas per dimensionality, GSA scalar atlas, V&C mask, and the deterministic animated IGN sequence; they are not confidence intervals. Means are averages of per-window pooled RMSEs, after averaging windows within each HSN root, PCG salt, or PCG-offset Weyl seed. Seed namespaces are distinct and unpaired. Different integrand sets appear in the two panels, so their absolute heights do not measure the same error functional. GSA is shown only in the scalar panel because its source atlas contains one value per sample. IGN is also shown only in the scalar panel: its historical fixed-offset second component is correlated, and its two-value diagnostic is documented separately in [the IGN notes](ign-baseline.md). The result is development-only and does not establish parity. Run `python -m unittest discover -s research/baked-hsn -p test_plot_short_history.py` to check aggregation, recorded means, root-seed filtering and missing-window rejection.

The deterministic [run-condition index](run-log.md) groups recorded metrics into one CSV row per source, condition and sampler, with recorded deltas and caveats. It does not identify independent experiment invocations.

The [PCG-offset integer Weyl baseline](cprks-baseline.md), called Hash + R_d in the pinned HSN reference, now has development-only one- and two-value reset and prefix metrics. It was checked against the seedable JavaScript reference and uses matched 8-bit output.

## Experiment 031: edge-aware filtering probe

The [synthetic edge probe](edge-filter-baseline.md) compares HSN and FAST through a fixed-guide à-trous filter. A greater-than-twofold HSN advantage for one threshold pair shrinks substantially for a second development pair. The larger result remains unverified on a preregistered held-out integrand; the clean guide and fixed FAST atlas limit interpretation.

## Experiment 032: matched spectral shape

The [matched spectral probe](spectral-shape-matched.md) compares individual 128², 8-bit periodograms for six baselines and separate four-seed HSN and white ensembles. Its individual-periodogram anisotropy values are not comparable to the ensemble-based target. Repeating the 64² V&C mask produces pronounced peaks at 128².

## Experiment 033: two-value dependence

The [pair-dependence probe](pair-dependence.md) measures coarse joint occupancy and linear correlation in spatial fields and per-pixel temporal sequences. These characterize different aspects of the samples and do not establish integration-error parity. Its exploratory greater-than-twofold occupancy contrast remains unverified on a preregistered held-out integrand.

The [fresh flat-field timing audit](candidate-flatfield-timing.md) times a procedural HSN proxy and identifies candidate-interface coverage, fresh rendering and reference verification needed to time a complete candidate evaluation. It does not measure a bHSN baker.

The [development candidate interface](candidate-flatfield.md) now accepts a trusted Python sampler plug-in for the one- and two-value reset and prefix subsets. The bundled HSN plug-in matches all 32 reset conditions and eight seed/dimension prefix conditions exactly; complete Tier A candidate evaluation still requires the other measurements and provenance controls described in the timing audit.

The [candidate spectral evaluator](candidate-spectra.md) uses the same plug-in contract and exactly reproduces 32 scalar and 16 threshold HSN development observations. The two metrics deliberately retain their different white-reference definitions.

The [candidate filter-grid evaluator](candidate-filter-grid.md) adds two-value thresholds under Gaussian σ=1, σ=2 and binomial filters. Its HSN plug-in reproduces all 192 recorded filter conditions and 3,072 individual threshold errors.

The [SSR reference manifest](ssr-reference-manifest.md) verifies the preserved reference files and six documented source hashes. Its capture metadata does not bind those source files to the images, and the full scene dependency graph is not verified.

The [fresh SSR interface](ssr-candidate-interface.md) has been exercised end to end for the fixed HSN and FAST modes. It checks the reference and source manifest and records fresh-capture metadata and single-scene error. The original captures recorded an adapter requested separately from the renderer device; new candidate captures bind the actual renderer device, but the older reference remains unverified. A baked candidate is not yet registered and the measurement cannot establish parity.

The [fresh HSN proxy orchestrator](phase1-fresh-hsn.md) combines development flat-field and spectrum checks with reference verification and a fresh SSR capture. It is not a complete candidate or Tier A benchmark; the candidate renderer binding is checked, while the older reference remains device-unverified.

The [independent scrambled Sobol temporal reference](sobol-temporal-reference.md) reproduces the historical reference and shows the effect of 8-bit quantization. It is not an Ahmed–Wonka or Belcour–Heitz screen-space sampler; those baselines still need verified implementations.

## Experiment 034: renderer-bound 4K throughput

The Experiment 010 fullscreen comparison was repeated with the renderer-device binding check enabled. All 15 runs identified the actual renderer device's creating adapter as non-fallback NVIDIA Pascal. The same 60-frame warmup, sequential five-second completed-frame intervals, queue drains, three orders and disabled frame limits were used. Mean fps and ranges were: output-only 562.39 [554.80, 568.04], HSN scalar 516.34 [507.30, 532.40], FAST scalar 554.79 [548.77, 559.47], HSN four values 304.17 [303.21, 305.94], and FAST four values 557.94 [553.10, 565.98]. This is one GPU and a full-pass throughput comparison, not per-value latency or a baked-HSN measurement. Reproduce the table with `python research/baked-hsn/summarize_noise4k.py research/baked-hsn/noise4k-bound`; metadata and shaders are in that directory and the `noise4k-bound-throughput.zip` swarm artifact. The previous unbound result remains historical and its adapter binding cannot be recovered from saved metadata.

## Experiment 035: renderer-bound SSR reference

Four separately checkpointed 4,096-frame white-reference captures passed renderer-device binding checks on a non-fallback NVIDIA Pascal adapter. The [manifest](bound-ssr-manifest.md) verifies the 12 capture files and recorded source hashes. Each new mean image exactly matches the corresponding previous salted-reference mean, and the [reference comparison](compare-bound-ssr.md) gives unchanged HSN and FAST errors. This confirms numerical reproducibility on the checked renderer, not the old capture's device identity, source attestation, independent seed streams, ground truth or parity. Raw captures are in the four `ssr-reference-bound-s*.zip` swarm artifacts.


## Experiment 036: equal-budget scalar optimizer controls

The registered 192-run development study tested three FAST initializers and separate-method GSA at four device-bake budgets. All 144 jobs at 10, 30 and 100 ms were late; all 48 at 1,000 ms were accepted. HSN initialization had lower descriptive scalar threshold RMSE than stratified or white FAST at every root and reported age at 1,000 ms. The 100 ms warm-start gate is **inconclusive**: no late output is treated as a quality result. [The decision](phase2-study-1-decision.md) gives the per-root ranges, actual timing scopes, reproducible analysis, the frozen-manifest browser-hash correction and raw-artifact IDs. The experiment used one browser-reported Pascal adapter class, uncontrolled caches and correlated timing repetitions; it establishes neither FAST parity nor a sub-100 ms bHSN bake. GSA has a different objective and fixed-last ordering.
