# Candidate two-value threshold filter grid

`candidate_filter_grid.py` evaluates a trusted sampler plug-in using the contract in [candidate-flatfield.md](candidate-flatfield.md), with 8-bit output bin centers and strict shape/range checks. It evaluates only development roots 1–4 and starts 0/8/16/24; no held-out HSN roots or scenes are requested.

```text
python research/baked-hsn/candidate_filter_grid.py HSN_CHECKOUT research/baked-hsn/candidate_hsn_plugin.py --check-hsn
python research/baked-hsn/candidate_filter_grid.py HSN_CHECKOUT MY_PLUGIN.py
```

For each 128² field and threshold pair in `{0.2, 0.4, 0.6, 0.8}²`, the integrand is `[u < a][v < b]` with continuous uniform truth `a*b`. After a reset, a normalized EMA with α=0.1 is sampled at ages 1/2/4/8; errors are filtered with periodic Gaussian σ=1 or σ=2 (truncate 4), or the 3×3 binomial kernel. JSON preserves all 16 threshold MSEs and their pooled RMSE for every root, start, age and filter. Means across pixels are not independent trials. It does not evaluate FAST or make a parity claim, and repeated reset windows are correlated.

The optional reference check pins the normalized SHA-256 of `two-value-filter-grid.json` and compares all 192 HSN conditions and 3,072 individual MSEs plus pooled RMSE exactly. `candidate-hsn-filter-grid.json` records the successful check. For a new candidate omit `--check-hsn`: that flag asserts identity with HSN. The plug-in source hash is recorded, but any transitive dependencies and candidate settings must be identified and validated separately. This script covers only one development metric family; it is not a full Tier A evaluation or a GPU bake result.

`python -m unittest discover -s research/baked-hsn -p test_candidate_filter_grid.py` verifies an analytic constant-sample grid, conservation of a periodic impulse under all filters, rejection of an invalid root before calling the candidate, result coverage and pooling. The exact HSN cross-check is an integration comparison against the previous implementation.
