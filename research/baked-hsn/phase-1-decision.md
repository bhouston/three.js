# Phase 1 decision memo

**Decision: gate remains open.** Continue development-only baseline work. Neither proceed to Phase 2 experiments nor inspect held-out scenes or seeds yet. Phase 2 infrastructure may be prepared without evaluating its candidates.

## Evidence obtained

- The historical σ=1 spatial threshold metric for HSN, PCG white and FAST spatial reproduces exactly from four development realizations. This is one metric, not the entire historical table. [Experiment 005](README.md#experiment-005-reproduce-the-published-spatial-threshold-metric).
- The archived temporal-spectrum rows for HSN, white, and FAST reproduce to floating-point precision. Their original sampler precision differs; see [Experiment 015](README.md#experiment-015-historical-temporal-spectrum-reproduction).
- Another 54 archived spatial-over-time values reproduce to floating-point precision under their historical protocol; see [Experiment 016](README.md#experiment-016-historical-spatial-quality-over-time).
- The historical two-value prefix convergence suite reproduces 228 values to floating-point precision across 14 flat-field integrands, without spatial filtering or common quantization; see [Experiment 017](README.md#experiment-017-historical-two-value-convergence).
- The same 14 integrands have a matched-quantization development comparison for short resets and long prefixes; see [Experiment 019](README.md#experiment-019-14-two-value-integrands-with-matched-quantization).
- Development short-history measurements now cover normalized EMA α=0.1 at 1, 2, 4 and 8 frames, four HSN seeds crossed with four starts, two scalar thresholds, a smooth scalar integrand a two-value box, and a 16-box threshold grid. They are not a full integrand or scene audit. The FAST windows are slices of one fixed atlas. [Experiment 007](README.md#experiment-007-crossed-development-seeds-and-reset-windows).
- The low-frequency scalar and binary-threshold power probes are defined with explicit frequency cutoff, quantization and white normalization. They do not yet establish cross-harness agreement for the complete spectrum suite. [Experiments 002 and 004](README.md#experiment-004-scalar-low-frequency-power).
- Corrected-clock HSN and FAST SSR captures on a verified GTX 1050 use the same static scene and white reference, and include exploratory LDR-FLIP. The reference's nominal white seeds were overlapping frame shifts, not independent streams; the three sampler history offsets are not independent seeds or scenes. [Experiment 006](README.md#experiment-006-corrected-clock-ssr-development-capture).
- Sequential GPU-completed throughput is measured for the full 1080p SSR scene and isolated 4K sampler passes, with explicit warmup and queue drains. The isolated throughput is not a per-value latency measurement. [Experiments 008](README.md#experiment-008-sustained-1080p-ssr-throughput) and [010](README.md#experiment-010-isolated-4k-sampler-passes).

## Gate requirements still missing

Reproduce the remainder of the published tables without breaching the split; specify how to reconcile their historical seed selection with the development/held-out rule. Add the full prescribed one- and two-value integrand suite and documented aggregation, short-history and spectral coverage, and any required baseline comparisons with identical quantization. Validate capture/reference fidelity, independently seeded or otherwise independent quality replications, and a repeatable gate command whose total duration satisfies the five-minute target. Characterize per-value cost beyond isolated-pass throughput and connect a GPU bake timer to the real baker; a synthetic timestamp probe is validated, but cannot measure the proposed method until a baker exists. The complete gated suite has not been timed.

The historical GPU rows predate the frame-clock correction; their rerun on a different GPU and reference cannot be treated as a same-condition reproduction. A deterministic FAST atlas and three warmup offsets do not support a parity confidence interval. The Phase 1 gate should be assessed against attainable baseline metrics, with any metric requiring an as-yet-unimplemented baker explicitly recorded as not applicable to the baseline rather than silently marked passed.

## Decision path

Complete and validate the development baseline and reference. If the five-minute requirement is infeasible, measure where the time is spent and document a revised gate before moving on; do not claim it passed. Once Phase 1 is closed, conduct the equal-completed-work cold and warm controls, including actual overshoot and setup costs. Phase 2 determines the subsequent method; a failed or inconclusive warm-start advantage must change the research direction rather than be skipped.
