# Two-value threshold grid under three spatial filters

Run `python research/baked-hsn/two_value_filter_grid.py /path/to/houston-stratified-noise`. This development-only experiment extends the previously recorded 16 two-value box thresholds to three periodic spatial filters: Gaussian σ=1 and σ=2 (truncate=4), and the 3×3 binomial kernel. The script hash-checks its sampler and fixed FAST atlas. At 128×128 it crosses HSN root seeds 1–4 with reset starts 0, 8, 16 and 24, evaluates 1, 2, 4 and 8 frames with a normalized EMA α=0.1, and quantizes HSN and FAST to the same 8-bit bin centers. Ground truth is the continuous-domain box integral. Per-threshold MSE is retained in the JSON.

Each table cell is the arithmetic mean of per-run pooled RMSE with its observed range, first HSN across 16 seed/window combinations, then FAST across four windows of one fixed atlas. Neither range is a confidence interval; windows and pixels are correlated, and FAST has no independent atlas realizations.

| Filter | Age | HSN mean (range) | FAST mean (range) |
| --- | ---: | ---: | ---: |
| Gaussian σ=2 | 1 | 0.036289 (0.035654–0.036820) | 0.022847 (0.022572–0.023327) |
| Gaussian σ=2 | 2 | 0.026164 (0.025818–0.026830) | 0.016114 (0.015981–0.016282) |
| Gaussian σ=2 | 4 | 0.017550 (0.016989–0.017826) | 0.011344 (0.011283–0.011379) |
| Gaussian σ=2 | 8 | 0.012310 (0.012136–0.012455) | 0.008078 (0.007981–0.008150) |
| Binomial 3×3 | 1 | 0.121134 (0.120407–0.122190) | 0.098005 (0.097675–0.098227) |
| Binomial 3×3 | 2 | 0.083236 (0.082563–0.083899) | 0.065921 (0.065729–0.066122) |
| Binomial 3×3 | 4 | 0.054598 (0.054056–0.055128) | 0.043263 (0.043204–0.043323) |
| Binomial 3×3 | 8 | 0.040426 (0.040277–0.040613) | 0.028229 (0.028154–0.028344) |

The σ=1 values are included as a check. `python -m unittest discover -s research/baked-hsn -p test_two_value_filter_grid.py` matches all 1,280 common per-threshold MSE values in the previously recorded `box-thresholds.json`, exactly on the machine used. The new filter results show a development-set gap for these probes, not a claim about in-engine quality, statistical parity, held-out scenes or completion of Phase 1.
