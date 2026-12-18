# Baked Houston Stratified Noise: research notes

**Status: exploratory, Phase 1 not passed.** This is a research draft, not a claim of FAST parity or a finished implementation. The initial goal is a zero-download, spatially baked HSN sampler with analytic integer playback, evaluated against FAST under matched filters and budgets. The research plan and targets are hypotheses until reproduced with the same harness.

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

No baseline reproduction, GPU bake timing, reset-history study, FLIP evaluation, or quality comparison has yet been performed in this branch. Preserve seeds 5–8, VXGI, GGX and motion scenes for the frozen evaluation. Development work uses seeds 1–4 and the SSR scene.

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
