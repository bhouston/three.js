# Phase 1 timing gate: cached evaluation versus reference rebuild

This is an evidence-based proposal for revising the timing gate, not a declaration that Phase 1 is complete. The original requirement was that all Tier A metrics run under five minutes after reproducing the published baseline tables. A reference rebuild and a candidate evaluation are distinct operations: the reference can be prepared once, frozen with inputs and hashes, then reused for repeated evaluation, but cached analysis cannot establish the cost or correctness of recreating that reference. Neither may be relabeled as the other.

On the physical NVIDIA GTX 1050, four corrected-salt, 4,096-frame static development SSR reference captures took 191.94, 179.69, 153.95 and 161.61 seconds of capture wall time, a sum of 687.19 seconds. This excludes any extra browser startup or preparation time and is already more than five minutes. See `ssr-reference-4096.md` and its metadata. The six existing 256-frame HSN/FAST capture jobs took approximately 64.16 seconds in total from their capture metadata, with warmups, on the same GPU; these are historical measurements, not a timed current six-job suite and exclude browser setup. The cached reference is a filtered white-noise approximation, not an exact or independently validated truth; its four deterministic salt streams are not established as statistically independent.

## Proposed revised gate

1. Require a separately reported reference rebuild: specified GPU, browser, scene and source hashes; wall time including setup, compilation, rendering, completed GPU work, readback, and serialization; raw files and hashes; reference stability tests and limitations. There is no five-minute bound on that one-time rebuild. Regenerate it whenever any frozen input changes or validation fails.
2. Freeze the reference and inputs by content hash. A candidate evaluation timing run begins with the reference bytes on disk, includes hash verification, fresh candidate generation and rendering, all required filters, readback, comparisons, and reporting; it excludes reference reconstruction only. Report one cold run plus warmed repeats and their range, and list hardware and inputs. Require the complete *implemented and prespecified* development Tier A evaluation to fit the agreed budget on the designated hardware. If it does not fit five minutes, measure and explicitly decide a different bound before closing the gate.
3. Preserve the original reproduction requirement independently: reproduce or explicitly disposition each published baseline result, keeping historical quantization and corrected frame clocks distinguishable. A cached timing pass does not satisfy this scientific gate. No change to the held-out split or Phase 2 order is implied.

## Existing coverage and missing work

| Tier A item | Available development computation | Remaining before a complete Tier A gate |
| --- | --- | --- |
| One-/two-value single-frame and reset error | `one_value_quantized.py`, `two_value_quantized.py`, `two_value_filter_grid.py`: matched 8-bit HSN/FAST, 1/2/4/8-frame EMA, Gaussian/binomial and flat-field integrands; white, V&C, scalar GSA and restricted STBN baselines have additional scripts. | Final prespecified integrand and aggregation match to every headline claim; independent FAST realizations; complete common baselines. GSA is scalar only. |
| Low-frequency suppression | `scalar_spectrum.py`, `spectral_shape.py`, `spectral_ensemble_dev.py` measure declared scalar/threshold spectra and ensembles. | Full prescribed cross-sampler and frame/threshold coverage and cross-harness definition check. |
| SSR / VXGI in engine | Corrected static SSR HSN/FAST captures and corrected white reference, with `ssr_reference_check.py` for cached reanalysis. | Fresh-candidate SSR capture workflow with frozen settings and reference fidelity validation; VXGI and motion remain held out; scene-level reset-age metrics and independent replications are not available. |
| Bake time | Synthetic GPU timestamp probe and FAST optimizer timing instrumentation. | Actual bHSN baker and its end-to-end cold-device measurements; not applicable as a baseline reproduction before a baker exists. |
| Runtime cost | Completed-frame 4K sampler throughput and full-scene SSR throughput. | Isolated per-value cost/latency with a defensible protocol and the actual baked runtime sampler. |

## Cached development replay

`phase1_cached_evaluation.py` is a strict wrapper around `regenerate.py`. It requires all five local inputs (pinned HSN checkout, original SSR raw captures, separately obtained research-only STBN archive, GSA checkout, corrected 4,096-frame SSR raw captures), rejects skipped inputs, checks 76 recorded JSON result sets and propagates a nonzero exit on mismatch. The underlying experiment scripts verify relevant input assets, and the SSR reference replay recomputes raw image SHA-256 hashes and checks them against the committed output. It performs CPU computations and reanalyses cached GPU captures; it does not create new candidate captures, rerun the GPU, validate a novel baker, or measure every Tier A item. The command and machine timing recorded below are therefore a bounded replay, not the proposed complete candidate-evaluation gate. The first timed revision checked 23 outputs; subsequent baseline and diagnostic additions increase the current count to 76.

```text
python research/baked-hsn/phase1_cached_evaluation.py HSN_CHECKOUT SSR_CAPTURE_DIRECTORY STBN_ZIP GSA_CHECKOUT SSR_REFERENCE_4096_DIRECTORY
```

Asset restrictions and provenance for the external STBN archive are documented in `stbn-baseline.md`; it is not committed or redistributed here. SSR raw captures are provided as swarm artifacts. Retain the reference checksum verification; a file merely existing in a cache is insufficient.

## Historical eight-realization rows and the held-out split

The published spatial `run_all.py` sets `R=8`; its seeded HSN and PCG-white D2 fields use seeds 1 through 8. Running that unmodified eight-field HSN path would inspect seed labels 5–8, so this development replay must not do so. The four-field `spectral_ensemble_dev.py` result applies the same D2 formulas to seeds 1–4 only, and `verify_spectral_ensemble_original.py` compares against the original `compute()` with its loader explicitly clamped to four fields. That verifies the implementation on the subset, not the eight-realization numerical value; averaging count affects anisotropy, so no 2% reproduction of the historical −9.1 dB result is claimed. The exact historical HSN/seeded-white eight-field rows must wait until the candidate configuration and final evaluation protocol are frozen, with the exposure and its impact on held-out analysis explicitly recorded. A separately authorized split revision would require its own written decision; this document does not change the split.

The historical σ=1 spatial threshold result in `reproduce_spatial.py` is a *four-realization published metric* and can be reproduced with its four development inputs; it is not an eight-field row. The historical temporal-spectrum, spatial-over-time and two-value convergence scripts also reconstruct their separately documented original single-seed protocols; those matches do not imply reproduction of eight-field D2. The eight-slice FAST-only spatial D2 row has since been reproduced from the verified original source and selection, without evaluating HSN seeds 5–8; see `fast-spatial-d2.md`. Those slices are not seed-generated independent atlases, so this establishes only that one fixed atlas's historical row. Archived published numbers may be cited as historical context, but reading or comparing them is not the same as rerunning the underlying held-out inputs.

Three sequential runs on Build001 (AMD Ryzen 9 5950X, Windows 11, Python 3.12.16) verified all 23 recorded outputs in 86.30, 84.53 and 80.87 seconds, mean 83.90 seconds. Timing starts inside the wrapper before launching the child replay and ends after it exits, so includes child interpreter startup and the full recorded CPU replay; it excludes wrapper interpreter startup and final JSON output. Filesystem cache state was not controlled, so these are observed sequential timings, not cold-cache measurements. The machine-readable record is `phase1-cached-timing.json`. This particular development subset satisfies a five-minute replay time, but does not demonstrate that fresh candidate evaluation or every Tier A metric does. Tests run with `python -m unittest discover -s research/baked-hsn -p test_phase1_cached_evaluation.py` and check missing inputs, skipped results, failed child replay and correct success scope.

An integration rerun with the additional matched threshold-spectrum output verified 24 results in 82.63 seconds; its wrapper output is `phase1-cached-24-check.json`. This is one further cached replay, not a fresh candidate evaluation or a cold-cache timing distribution. It predates the FAST spatial D2 check.

A later integration replay including the FAST spatial D2 check verified 25 results in 84.02 seconds; see `phase1-cached-25-check.json`. Its scope and cache limitations are the same.


An integration replay including the IGN, PCG-offset Weyl, edge-filter and matched spectral diagnostics verified 29 results in 115.23 seconds. Other development work was active on the machine, cache state was uncontrolled, and this single replay excludes GPU recapture. The subsequently added pair-dependence diagnostic is the thirtieth result; it was independently reproduced but was not part of this 29-result timing.

A later integration replay verified all 30 results, including pair dependence, in 104.80 seconds under the same cached-replay limitations. Cache state and concurrent work were uncontrolled.

A later integration replay including the initial candidate-interface HSN check verified 31 results in 116.55 seconds, subject to the same cached-replay limitations. The candidate prefix extension was added afterwards and is not included in that timing.

A repeat after adding candidate-prefix checks verified the 31-result replay in 119.27 seconds. The candidate-spectrum result was added subsequently as the 32nd result. The fresh fixed-mode SSR candidate workflow has separately completed one HSN and one FAST capture, but still does not provide the complete candidate gate.

A later replay verified 32 recorded results in 136.12 seconds, including candidate spectrum checks, with the same uncontrolled cache and workload limitations. A fresh-HSN orchestration script has since been added, but its SSR device binding remains unverified and it is not a complete Tier A gate.

The expanded 33-result cached replay, including the independent temporal Sobol reference, passed in 120.82 seconds. It remains a CPU replay, with cache state uncontrolled; it neither recaptures the GPU reference nor completes Tier A.

A 46-result cached integration replay passed in 250.36 seconds, with concurrent workload and cache state uncontrolled. It excludes the subsequent box-history and spatial-D1 additions and remains distinct from fresh complete Tier A evaluation.

A 56-result replay completed in 323.66 seconds; this single cached CPU replay exceeds five minutes, with concurrent work and cache state uncontrolled. It precedes the X1 and X5 additions. This is not a complete Tier A candidate evaluation and does not settle an optimized gate budget.

A 61-result cached replay including the historical X1 and X5 checks passed in 409.90 seconds, with concurrent work and uncontrolled caches. The subsequent long-index, X4 and spatial additions are not included in that timing.

The 70-result cached replay passed in 456.46 seconds with concurrent work and uncontrolled cache state. It includes the spatial threshold and seed-free window sweeps, X4 and long-index additions, but not the later two-/four-value dependence reproductions. It is not a fresh complete candidate evaluation.

The full 76-result cached replay passed in 564.14 seconds with concurrent work and uncontrolled cache state. This aggregate replay contains many independently bounded checks and is not the revised fresh candidate timing or the original complete Tier A gate.
