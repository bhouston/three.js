# Historical spatial threshold filter sweep

`python research/baked-hsn/spatial_threshold_sweep.py HSN_CHECKOUT` reproduces the historical four-realization spatial threshold-error protocol for HSN, PCG white and FAST spatial. It verifies pinned source, atlas and original `results.json` hashes. Across these three rows it matches 33 pooled raw cells and 528 per-threshold raw cells (16 thresholds × 11 filters), to relative tolerance 10⁻¹² and absolute tolerance 10⁻¹⁵. An independent rerun matched the saved JSON exactly. This expands the existing σ=1 reproduction to the full E2/E4 filter sweep for these methods only.

The protocol uses a 256² crop at (1024,1024), 32 pixels of padding, HSN and white seeds 1–4, FAST spatial slices 0, 4, 8 and 12, and thresholds `(i + .5)/16`. It uses the original float32 periodic filtering on the padded fields: Gaussian σ=.5, .75, 1, 1.5, 2, 3, 4, 6, 8 (truncate 4), and 3×3/5×5 box filters. Pooled RMSE is the square root of the mean MSE over thresholds and four realizations. Samplers retain original mixed precision; FAST is an 8-bit fixed spatial atlas and its slices are not independent atlas realizations.

| Sampler | Gaussian σ=.5 | σ=1 | σ=2 | σ=8 | Box 3 | Box 5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| HSN | .237545 | .071149 | .022834 | .001706 | .094952 | .046474 |
| White | .262097 | .115114 | .057516 | .014536 | .136052 | .081543 |
| FAST spatial | .228143 | .043623 | .011637 | .002360 | .071827 | .036035 |

These are deterministic historical pooled values, not confidence intervals, a matched-precision comparison, a temporal-atlas result, or proof of FAST parity. Other sampler rows remain unverified. No held-out roots or scenes were evaluated.
