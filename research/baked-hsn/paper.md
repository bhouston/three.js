# Baked Stratified Noise: A Research Draft

**Draft; experiments and method incomplete.** This document records the research question, experimental definitions and development observations. It does not claim that a baked sampler achieves FAST quality or a sub-100 ms bake. Results may change as the harness and evaluation mature.

## Abstract

Stochastic effects in real-time rendering need spatially and temporally well-distributed samples, but precomputed spatiotemporal masks require either a download or generation. Houston Stratified Noise (HSN) is a procedural sampler with exact local stratification and integer temporal playback; its reported spatial error is higher than that of filter-adapted masks on some integrands. We investigate whether a small, locally generated and optimized HSN-derived mask can improve this trade-off. The method and bake-time targets remain untested. As a first step, we reproduce a published single-frame threshold metric, evaluate reset histories and spectra on development inputs, and recapture a static screen-space reflections (SSR) scene with a corrected frame clock. The development SSR runs yield mean RMSE 0.00304845 for HSN and 0.00304097 for FAST against a four-white-capture reference on one NVIDIA GTX 1050; these correlated runs do not establish equivalence. No held-out evaluation is reported.

## 1. Introduction

Real-time sampling is consumed by spatial filters and temporal accumulation. A practical sampler must balance filter-adapted error, temporal behavior after resets, memory, download and startup time. HSN constructs a hierarchical 8×8 spatial pattern procedurally and rotates it over time using integer Weyl steps. FAST optimizes a spatiotemporal texture for a specified reconstruction filter. A proposed baked HSN sampler would generate a small spatial mask locally, refine choices that preserve useful HSN structure, and retain analytic playback. Whether it reaches FAST quality or the desired startup cost is an open question.

The research questions are: (1) how much quality is gained by the HSN warm start at equal completed-work budgets; (2) whether optimizing tile phases or hierarchical scrambles improves the filter-adapted loss while preserving the claimed strata; (3) how much more quality unrestricted changes achieve; and (4) whether results survive playback, integrand warps, scenes and hardware. A negative result at any gate is part of the outcome.

## 2. Background and related work

Stratification controls the distribution of a finite set; low-discrepancy sequences address integration across samples; blue-noise spectra suppress low spatial frequencies; and spatiotemporal masks target behavior across both dimensions. Filter-adapted sampling explicitly optimizes error for a chosen reconstruction filter. Relevant starting points include [HSN](https://ben3d.ca/blog/houston-stratified-noise), [FAST](https://arxiv.org/abs/2310.15364), [STBN](https://arxiv.org/abs/2112.09629), and [Belcour and Heitz](https://arxiv.org/abs/2105.12620). The implementation and evaluation in this draft use the [HSN reference repository](https://github.com/bhouston/houston-stratified-noise), including the FAST atlas and its documented licenses. Further related work and attribution remain to be developed before submission.

## 3. Proposed method and open questions

The candidate stores a periodic two-dimensional mask per sampling dimension and adds a dimension-specific u32 step at playback. Optimizing tile phases, hierarchical scramble choices, and unrestricted swaps are distinct candidate tiers. The optimizer, loss, execution schedule, texture format and TSL integration have not been implemented or validated here. In particular, value rotation preserves circular spacing but need not preserve the thresholded spectrum. A repeated mask also differs from non-periodic procedural HSN outside its first period, so changing samplers during a session is not automatically seamless. Local swap schedules must account for both changed footprints, their interactions and periodic boundaries.

## 4. Experimental protocol

Development uses flat-field inputs, seeds 1–4 and the static SSR scene. Seeds 5–8, VXGI, a new GGX scene and motion remain held out until configuration freeze. Compare inputs, quantization, playback, integrands, filter, scenes and measurements under explicit matching rules. The equivalence margin and paired inference procedure must be frozen before inspecting held-out results. An interval containing zero does not establish equivalence; a suitable equivalence interval must lie inside the declared margin. Independent seeds or scenes are experimental units; repeated captures at different warmup offsets of one scene are not independent scenes.

For GPU measurements, use a verified physical adapter and report cold end-to-end wall time separately from GPU execution timestamps. A throughput comparison requires warmup, sequential implementations, no vsync or frame cap, several seconds of completed frames and a drained queue. Record actual budget and overshoot for optimizer checkpoints. Full reproducibility requires pinned inputs, recorded code and environment, and archived raw data.

## 5. Development observations

The reproducible experiments and raw scalar results are in [README.md](README.md). The original four-realization, σ=1 single-frame threshold RMSE reproduces exactly: HSN 0.0711489243, PCG white 0.1151141047 and FAST spatial 0.0436232207, using that historical protocol. This establishes one component of the baseline, not the full Phase 1 gate.

A separate matched 8-bit experiment evaluates four HSN seeds across four reset start frames, compared with four windows of one FAST atlas. It observes an integrand-dependent short-history gap: FAST wins the tested `u²` and two-value box cases at each of 1, 2, 4 and 8 frames, while HSN wins the 0.5 threshold at two and eight frames. These are development observations and ranges, not inference over independent FAST atlases. A scalar low-frequency probe at 0.1 Nyquist yields approximately −12 to −14 dB for HSN and −25 to −27 dB for FAST on its selected frames, normalized to expected 8-bit white-noise power. Other spectrum definitions need not produce the same numbers.

For corrected-clock SSR on one static scene and a GTX 1050, the HSN mean RMSE is 0.00304845 and the FAST mean is 0.00304097 against the mean of four 1,024-frame white captures. These are three warmup offsets per sampler; they do not establish parity. Exploratory LDR-FLIP for one final frame per run, after a fixed Reinhard/sRGB transform, also does not establish perceptual equivalence. Capture metadata, hashes, explicit limitations, and analysis scripts accompany the results.

## 6. Research gates and limitations

Phase 1 remains open: the full published baseline, all required Tier A metrics within the time target, and a validated timing harness are not yet established. Phase 2 requires completed-work-matched FAST and GSA controls with cold startup and warm optimizer costs separated. Those controls decide whether to pursue structural optimization or pivot. Phases 3 and 4 evaluate the proposed structural and unrestricted tiers only after those gates. Freeze the configuration before Phase 5; all held-out scenes, seeds, motion, perception and hardware spread remain outstanding. Phase 6 requires scripts that rebuild every reported figure and table.

Current limitations include a single development GPU and scene, one deterministic FAST atlas in the flat-field comparison, a filtered white-noise engine reference with residual error, correlated runs, an incomplete metric suite and no bake implementation. No claim is made about mobile or integrated hardware, production startup cost, perceptual quality under motion, or equivalence to FAST.

## 7. Conclusion

The baseline checks expose concrete constraints on the proposed sampler and provide reproducible development measurements. They do not yet establish the quality, performance or feasibility of baked HSN. The next decisions depend on completing the baseline and equal-budget controls, then evaluating any optimized candidate against the frozen protocol.
