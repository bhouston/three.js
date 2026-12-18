# Historical four-value box-history reproduction

Run `python research/baked-hsn/box_history_four_value_reproduction.py HSN_CHECKOUT SAMPLER` for each of `hsn`, `white` and `fast`. The script checks hashes for the pinned original sampler, integrands, analysis code, FAST atlas and `D.json`, calls the original sampling and filtering functions, and checks every resulting cell against the historical archive.

This reproduces the original four-value five-window protocol: 144² input, central 128² after filtering, frame windows starting at 3/44/85/126/167, lengths 1/4/8/16/32, and spatial filters none, 3×3 box, Gaussian σ=1 and Gaussian σ=2. All 19 integrands and three original groups yield 440 checked cells per sampler; all 1,320 HSN/white/FAST cells match exactly on Build001. HSN uses historical root 0 and PCG uses salt 0; the FAST atlas is a single fixed asset. No held-out HSN roots or scenes are evaluated. Historical HSN/white output has 24-bit precision and FAST has 8-bit bin-center precision.

For the all-integrand group and Gaussian σ=1, the pooled RMSEs at lengths 1/4/8/16/32 are:

| Sampler | 1 | 4 | 8 | 16 | 32 |
| --- | ---: | ---: | ---: | ---: | ---: |
| HSN | 0.112208 | 0.048834 | 0.028510 | 0.017994 | 0.010343 |
| PCG white | 0.128765 | 0.064421 | 0.045536 | 0.032261 | 0.022777 |
| FAST | 0.082733 | 0.040523 | 0.028317 | 0.019951 | 0.014080 |

The fixed atlas, five frame windows and pixels are correlated; these historical mixed-precision figures do not establish independent-run confidence intervals, matched-precision parity, or engine performance. They do not cover other sampler rows, other dimensions or Phase 2. The three deterministic JSON files omit execution times. Sequential wall observations on Build001 were 6.55 seconds HSN, 6.68 seconds white and 6.30 seconds FAST, including interpreter startup and serialized output; filesystem cache and competing workloads were uncontrolled.

`python -m unittest discover -s research/baked-hsn -p test_box_history_four_value_reproduction.py` checks sampler and condition coverage, recorded archive agreement and group RMS aggregation. The main command performs the full archive checks on each run.
