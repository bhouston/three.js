# Candidate versus fixed FAST threshold-grid comparison

The Phase 1 review identified a gap between measuring a new plug-in and reviewing it against a common baseline: `candidate_filter_grid.py` previously emitted candidate results without a condition-aligned FAST comparison. This script performs that development-only comparison for the two-value threshold grid. It is one prerequisite for candidate screening, not a complete Tier A gate.

```text
python research/baked-hsn/candidate_filter_grid.py HSN_CHECKOUT MY_PLUGIN.py | Out-File -Encoding utf8 candidate-grid.json
python research/baked-hsn/candidate_grid_comparison.py candidate-grid.json | Out-File -Encoding utf8 candidate-comparison.json
```

The input must have the exact registered grid protocol and all 192 development conditions (roots 1–4, starts 0/8/16/24, ages 1/2/4/8, Gaussian σ=1/σ=2 or 3×3 binomial). The script pins the committed `two-value-filter-grid.json` hash, validates candidate and reference condition coverage, thresholds, pooled-MSE consistency, finite values and nonzero FAST denominators, and records hashes for the input, plug-in and FAST reference. A plug-in's hash alone does not identify its transitive dependencies: capture and validate those separately. Any duplicate, missing or out-of-split candidate condition is rejected.

For each root/start/age/filter, the JSON records the candidate and matching FAST pooled RMSE and their relative difference `(candidate - FAST) / FAST`. For each root/age/filter it also records the mean candidate and mean FAST RMSE over the four starts, and the relative difference of those two means. The latter is deliberately **not** the average of the four relative differences. The 16 threshold MSEs remain in the source candidate and reference files; pooled RMSE is the square root of their mean.

As an integration example, `candidate-hsn-grid-comparison.json` compares the already verified HSN plug-in with the same fixed FAST atlas. For Gaussian σ=1, the means over four HSN root summaries are +37.70%, +40.28%, +38.26% and +51.51% at ages 1, 2, 4 and 8; respective root-summary ranges are +37.37–38.04%, +40.07–40.51%, +38.09–38.40% and +51.11–51.98%. These numbers reproduce existing development measurements; they are not new optimization results.

FAST has one fixed atlas and the four frame windows are correlated. Candidate roots are not independent FAST realizations; these root ranges are not confidence intervals and cannot establish equivalence or FAST parity. The comparison does not measure bake cost, GPU execution, scene quality, other integrands, motion or held-out seeds. It must not be used to choose a final configuration after held-out evaluation.

`python -m unittest discover -s research/baked-hsn -p test_candidate_grid_comparison.py` checks alignment, per-root aggregation, malformed or held-out conditions and missing reference coverage. Recreate the HSN example by using `candidate-hsn-filter-grid.json` as the input.
